import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getServerSession } from 'next-auth';
import { put } from '@vercel/blob';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { resolvePaisKey } from '@/lib/billetes-service';
import { slugify } from '@/lib/utils';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);

function isSafeHttpsUrl(value: string) {
    try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

async function resolveImageUrl(
    file: FormDataEntryValue | null,
    urlValue: FormDataEntryValue | null,
    paisSlug: string,
    side: 'frente' | 'dorso'
): Promise<string> {
    if (file && file instanceof File && file.size > 0) {
        if (!ALLOWED_MIME_TYPES.has(file.type)) {
            throw new Error(`Formato no permitido para ${side}. Usa WebP, JPG o PNG.`);
        }
        if (file.size > MAX_IMAGE_BYTES) {
            throw new Error(`La imagen de ${side} supera el máximo de 5 MB.`);
        }
        const ext = file.type === 'image/png' ? 'png' : file.type === 'image/jpeg' ? 'jpg' : 'webp';
        const blobPath = `billetes/custom/${paisSlug}/${Date.now()}_${side}.${ext}`;
        const blob = await put(blobPath, file, { access: 'public' });
        return blob.url;
    }

    if (typeof urlValue === 'string' && urlValue.trim()) {
        const trimmed = urlValue.trim();
        if (!isSafeHttpsUrl(trimmed)) {
            throw new Error(`La URL de ${side} debe empezar con https://.`);
        }
        return trimmed;
    }

    throw new Error(`Debés subir un archivo o ingresar una URL HTTPS para el ${side}.`);
}

export async function POST(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }
        if (session.user.role !== 'SUPER_MASTER') {
            return NextResponse.json({ error: 'Permisos insuficientes' }, { status: 403 });
        }

        const formData = await req.formData();
        const rawPais = String(formData.get('pais') || '').trim();
        const denominacion = String(formData.get('denominacion') || '').trim();
        const anioEmision = String(formData.get('anioEmision') || '').trim();

        if (!rawPais || !denominacion || !anioEmision) {
            return NextResponse.json(
                { error: 'País, denominación y año de emisión son obligatorios.' },
                { status: 400 }
            );
        }

        const paisKey = resolvePaisKey(rawPais);
        if (!paisKey) {
            return NextResponse.json(
                { error: `País inválido: ${rawPais}` },
                { status: 400 }
            );
        }

        const paisSlug = slugify(paisKey) || 'pais';
        const imagenFrente = await resolveImageUrl(
            formData.get('fileFrente'),
            formData.get('urlFrente'),
            paisSlug,
            'frente'
        );
        const imagenDorso = await resolveImageUrl(
            formData.get('fileDorso'),
            formData.get('urlDorso'),
            paisSlug,
            'dorso'
        );

        const created = await prisma.billeteCustom.create({
            data: {
                pais: paisKey,
                denominacion,
                anioEmision,
                imagenFrente,
                imagenDorso,
                activo: true,
            },
        });

        revalidateTag('billetes');

        return NextResponse.json({ success: true, billete: created }, { status: 201 });
    } catch (error: any) {
        if (error?.code === 'P2002') {
            return NextResponse.json(
                { error: 'Ya existe un billete con esa denominación y año para este país.' },
                { status: 409 }
            );
        }
        const message = typeof error?.message === 'string' ? error.message : 'Error interno del servidor';
        const status = message.includes('Formato') || message.includes('supera') || message.includes('URL') || message.includes('Debés')
            ? 400
            : 500;
        console.error('Error en POST /api/billetes/custom:', error);
        return NextResponse.json({ error: message }, { status });
    }
}
