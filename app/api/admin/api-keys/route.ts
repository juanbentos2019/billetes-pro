import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

function parseOptionalLimit(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    if (!Number.isInteger(num) || num < 1) {
        throw new Error('Los límites deben ser números enteros mayores o iguales a 1.');
    }
    return num;
}

// GET /api/admin/api-keys?empresaId=... — lista claves (SUPER_MASTER)
export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (session.user?.role !== 'SUPER_MASTER') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const { searchParams } = new URL(req.url);
        const empresaId = searchParams.get('empresaId') || undefined;

        const keys = await prisma.apiKey.findMany({
            where: empresaId ? { empresaId } : undefined,
            select: {
                id: true,
                label: true,
                keyPrefix: true,
                activo: true,
                dailyLimit: true,
                totalLimit: true,
                lastUsedAt: true,
                createdAt: true,
                empresaId: true,
            },
            orderBy: { createdAt: 'desc' },
        });

        return NextResponse.json(keys);
    } catch (error) {
        console.error('Error en GET /api/admin/api-keys:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}

// POST /api/admin/api-keys — genera una nueva API key con límites opcionales
export async function POST(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (session.user?.role !== 'SUPER_MASTER') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const body = await req.json();
        const label = typeof body?.label === 'string' ? body.label.trim() : '';
        const empresaId = typeof body?.empresaId === 'string' ? body.empresaId.trim() : '';

        if (!label || label.length > 100) {
            return NextResponse.json(
                { error: 'El nombre de la clave es obligatorio (máx. 100 caracteres).' },
                { status: 400 }
            );
        }
        if (!empresaId) {
            return NextResponse.json(
                { error: 'El cliente (empresaId) es obligatorio.' },
                { status: 400 }
            );
        }

        let dailyLimit: number | null = null;
        let totalLimit: number | null = null;
        try {
            dailyLimit = parseOptionalLimit(body?.dailyLimit);
            totalLimit = parseOptionalLimit(body?.totalLimit);
        } catch (err) {
            return NextResponse.json(
                { error: err instanceof Error ? err.message : 'Límite inválido' },
                { status: 400 }
            );
        }

        const cliente = await prisma.empresa.findUnique({ where: { id: empresaId } });
        if (!cliente) {
            return NextResponse.json({ error: 'Cliente no encontrado.' }, { status: 404 });
        }

        const rawToken = `bdm_live_${crypto.randomBytes(24).toString('hex')}`;
        const keyHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const keyPrefix = `${rawToken.substring(0, 17)}...`;

        const created = await prisma.apiKey.create({
            data: {
                label,
                keyHash,
                keyPrefix,
                dailyLimit,
                totalLimit,
                empresaId,
            },
            select: {
                id: true,
                label: true,
                keyPrefix: true,
                activo: true,
                dailyLimit: true,
                totalLimit: true,
                lastUsedAt: true,
                createdAt: true,
                empresaId: true,
            },
        });

        return NextResponse.json(
            {
                ...created,
                rawToken,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error('Error en POST /api/admin/api-keys:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
