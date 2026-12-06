import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// GET /api/admin/api-usage?empresaId=...&days=30 — métricas de consumo de la API externa
export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const isSuperMaster = session.user?.role === 'SUPER_MASTER';
        const isEmpresaAdmin = session.user?.role === 'ADMIN_EMPRESA';

        if (!isSuperMaster && !isEmpresaAdmin) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const { searchParams } = new URL(req.url);
        const requestedEmpresaId = searchParams.get('empresaId');
        const days = Math.min(Math.max(Number(searchParams.get('days') || 30), 1), 365);

        const targetEmpresaId = isSuperMaster
            ? requestedEmpresaId || undefined
            : session.user?.empresaId || undefined;

        if (!isSuperMaster && !targetEmpresaId) {
            return NextResponse.json({ error: 'Empresa no asociada' }, { status: 400 });
        }

        const sinceDate = new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10);

        const logs = await prisma.apiUsageDaily.findMany({
            where: {
                ...(targetEmpresaId ? { empresaId: targetEmpresaId } : {}),
                date: { gte: sinceDate },
            },
            include: {
                empresa: { select: { id: true, nombre: true } },
                apiKey: { select: { id: true, label: true, keyPrefix: true, activo: true } },
            },
            orderBy: [{ date: 'desc' }, { count: 'desc' }],
        });

        const totalCalls = logs.reduce((acc, row) => acc + row.count, 0);

        return NextResponse.json({
            sinceDate,
            days,
            totalCalls,
            logs,
        });
    } catch (error) {
        console.error('Error en GET /api/admin/api-usage:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
