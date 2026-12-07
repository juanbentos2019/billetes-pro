import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';

function parseOptionalLimit(value: unknown): number | null {
    if (value === null || value === '') return null;
    const num = Number(value);
    if (!Number.isInteger(num) || num < 1) {
        throw new Error('Los límites deben ser números enteros mayores o iguales a 1.');
    }
    return num;
}

// DELETE /api/admin/api-keys/[id] — elimina una API key
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (session.user?.role !== 'SUPER_MASTER') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const key = await prisma.apiKey.findUnique({ where: { id: params.id } });
        if (!key) {
            return NextResponse.json({ error: 'Not found' }, { status: 404 });
        }

        await prisma.apiKey.delete({ where: { id: params.id } });
        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error('Error en DELETE /api/admin/api-keys/[id]:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}

// PATCH /api/admin/api-keys/[id] — actualiza estado o límites de una API key
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (session.user?.role !== 'SUPER_MASTER') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const key = await prisma.apiKey.findUnique({ where: { id: params.id } });
        if (!key) {
            return NextResponse.json({ error: 'Not found' }, { status: 404 });
        }

        const body = await req.json();
        const data: {
            activo?: boolean;
            dailyLimit?: number | null;
            totalLimit?: number | null;
        } = {};

        if (typeof body?.activo === 'boolean') {
            data.activo = body.activo;
        }
        if ('dailyLimit' in body) {
            data.dailyLimit = parseOptionalLimit(body.dailyLimit);
        }
        if ('totalLimit' in body) {
            data.totalLimit = parseOptionalLimit(body.totalLimit);
        }

        if (Object.keys(data).length === 0) {
            return NextResponse.json({ error: 'Sin cambios para actualizar.' }, { status: 400 });
        }

        const updated = await prisma.apiKey.update({
            where: { id: params.id },
            data,
            select: {
                id: true,
                label: true,
                keyPrefix: true,
                activo: true,
                dailyLimit: true,
                totalLimit: true,
                lastUsedAt: true,
                createdAt: true,
            },
        });

        return NextResponse.json(updated);
    } catch (error) {
        const msg = error instanceof Error ? error.message : 'Error interno del servidor';
        const status = msg.includes('límites') ? 400 : 500;
        console.error('Error en PATCH /api/admin/api-keys/[id]:', error);
        return NextResponse.json({ error: msg }, { status });
    }
}
