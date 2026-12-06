import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';

// PATCH /api/admin/api-clients/[id] — activa/pausa un cliente API o actualiza notas
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (session.user?.role !== 'SUPER_MASTER') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const body = await req.json();
        const data: { activo?: boolean; notasPagos?: string | null; nombre?: string } = {};

        if (typeof body?.activo === 'boolean') {
            data.activo = body.activo;
        }
        if (typeof body?.notasPagos === 'string') {
            data.notasPagos = body.notasPagos.trim() || null;
        }
        if (typeof body?.nombre === 'string' && body.nombre.trim()) {
            data.nombre = body.nombre.trim();
        }

        if (Object.keys(data).length === 0) {
            return NextResponse.json({ error: 'Sin cambios para actualizar.' }, { status: 400 });
        }

        const updated = await prisma.empresa.update({
            where: { id: params.id },
            data,
            select: { id: true, nombre: true, activo: true, notasPagos: true },
        });

        return NextResponse.json(updated);
    } catch (error) {
        console.error('Error en PATCH /api/admin/api-clients/[id]:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}

// DELETE /api/admin/api-clients/[id] — elimina un cliente API y sus claves/logs
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (session.user?.role !== 'SUPER_MASTER') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        await prisma.empresa.delete({ where: { id: params.id } });
        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error('Error en DELETE /api/admin/api-clients/[id]:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
