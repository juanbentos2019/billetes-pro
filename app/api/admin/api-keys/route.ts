import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import crypto from 'crypto';

function isAuthorizedAdmin(session: any) {
    return Boolean(
        session &&
        !session.error &&
        session.user?.empresaId &&
        (session.user.role === 'ADMIN_EMPRESA' || session.user.role === 'SUPER_MASTER')
    );
}

// GET /api/admin/api-keys — lista las claves de la empresa del usuario logueado
export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (!isAuthorizedAdmin(session)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const keys = await prisma.apiKey.findMany({
            where: { empresaId: session.user.empresaId! },
            select: { id: true, label: true, keyPrefix: true, activo: true, lastUsedAt: true, createdAt: true },
            orderBy: { createdAt: 'desc' }
        });

        return NextResponse.json(keys);
    } catch (error) {
        console.error('Error en GET /api/admin/api-keys:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}

// POST /api/admin/api-keys — genera una nueva clave (devuelve el token en claro UNA SOLA VEZ)
export async function POST(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (!isAuthorizedAdmin(session)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const body = await req.json();
        const label = typeof body?.label === 'string' ? body.label.trim() : '';
        if (!label || label.length > 100) {
            return NextResponse.json({ error: 'El nombre de la clave es obligatorio (máx. 100 caracteres).' }, { status: 400 });
        }

        // Generar token criptográficamente seguro: bdm_live_<48 chars hex>
        const rawToken = `bdm_live_${crypto.randomBytes(24).toString('hex')}`;
        const keyHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const keyPrefix = `${rawToken.substring(0, 17)}...`;

        const created = await prisma.apiKey.create({
            data: {
                label,
                keyHash,
                keyPrefix,
                empresaId: session.user.empresaId!,
            },
            select: { id: true, label: true, keyPrefix: true, activo: true, lastUsedAt: true, createdAt: true }
        });

        return NextResponse.json({
            ...created,
            rawToken, // Se muestra UNA sola vez al usuario; nunca más es recuperable
        }, { status: 201 });
    } catch (error) {
        console.error('Error en POST /api/admin/api-keys:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
