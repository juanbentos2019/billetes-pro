import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';

function isAuthorizedAdmin(session: any) {
    return Boolean(
        session &&
        !session.error &&
        session.user?.empresaId &&
        (session.user.role === 'ADMIN_EMPRESA' || session.user.role === 'SUPER_MASTER')
    );
}

// DELETE /api/admin/api-keys/[id] — elimina una API key
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (!isAuthorizedAdmin(session)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const key = await prisma.apiKey.findUnique({ where: { id: params.id } });
        if (!key || key.empresaId !== session.user.empresaId) {
            return NextResponse.json({ error: 'Not found' }, { status: 404 });
        }

        await prisma.apiKey.delete({ where: { id: params.id } });
        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error('Error en DELETE /api/admin/api-keys/[id]:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}

// PATCH /api/admin/api-keys/[id] — activa o desactiva una API key
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (!isAuthorizedAdmin(session)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const key = await prisma.apiKey.findUnique({ where: { id: params.id } });
        if (!key || key.empresaId !== session.user.empresaId) {
            return NextResponse.json({ error: 'Not found' }, { status: 404 });
        }

        const body = await req.json();
        if (typeof body?.activo !== 'boolean') {
            return NextResponse.json({ error: 'El campo activo debe ser booleano.' }, { status: 400 });
        }

        const updated = await prisma.apiKey.update({
            where: { id: params.id },
            data: { activo: body.activo },
            select: { id: true, label: true, keyPrefix: true, activo: true, lastUsedAt: true, createdAt: true }
        });

        return NextResponse.json(updated);
    } catch (error) {
        console.error('Error en PATCH /api/admin/api-keys/[id]:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
