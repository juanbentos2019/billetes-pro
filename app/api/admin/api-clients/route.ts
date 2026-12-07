import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// GET /api/admin/api-clients — lista clientes de la API con sus claves, límites y consumo
export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (session.user?.role !== 'SUPER_MASTER') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const today = new Date().toISOString().slice(0, 10);
        const thirtyDaysAgo = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);

        const [clientes, usageTotals, usage30d, keyTodayUsage, keyTotalUsage] = await Promise.all([
            prisma.empresa.findMany({
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true,
                    nombre: true,
                    activo: true,
                    notasPagos: true,
                    createdAt: true,
                    apiKeys: {
                        orderBy: { createdAt: 'desc' },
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
                    },
                },
            }),
            prisma.apiUsageDaily.groupBy({
                by: ['empresaId'],
                _sum: { count: true },
            }),
            prisma.apiUsageDaily.groupBy({
                by: ['empresaId'],
                where: { date: { gte: thirtyDaysAgo } },
                _sum: { count: true },
            }),
            prisma.apiUsageDaily.groupBy({
                by: ['apiKeyId'],
                where: { date: today },
                _sum: { count: true },
            }),
            prisma.apiUsageDaily.groupBy({
                by: ['apiKeyId'],
                _sum: { count: true },
            }),
        ]);

        const totalMap = new Map(usageTotals.map((u) => [u.empresaId, u._sum.count ?? 0]));
        const monthMap = new Map(usage30d.map((u) => [u.empresaId, u._sum.count ?? 0]));
        const keyTodayMap = new Map(keyTodayUsage.map((u) => [u.apiKeyId, u._sum.count ?? 0]));
        const keyTotalMap = new Map(keyTotalUsage.map((u) => [u.apiKeyId, u._sum.count ?? 0]));

        const enriched = clientes.map((c) => ({
            ...c,
            totalCalls: totalMap.get(c.id) ?? 0,
            calls30d: monthMap.get(c.id) ?? 0,
            apiKeys: c.apiKeys.map((k) => ({
                ...k,
                usedToday: keyTodayMap.get(k.id) ?? 0,
                usedTotal: keyTotalMap.get(k.id) ?? 0,
            })),
        }));

        return NextResponse.json(enriched);
    } catch (error) {
        console.error('Error en GET /api/admin/api-clients:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}

// POST /api/admin/api-clients — crea un nuevo cliente API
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
        const nombre = typeof body?.nombre === 'string' ? body.nombre.trim() : '';
        const notasPagos = typeof body?.notasPagos === 'string' ? body.notasPagos.trim() : '';

        if (!nombre || nombre.length > 100) {
            return NextResponse.json(
                { error: 'El nombre del cliente es obligatorio (máx. 100 caracteres).' },
                { status: 400 }
            );
        }

        const created = await prisma.empresa.create({
            data: {
                nombre,
                notasPagos: notasPagos || null,
                activo: true,
                estadoCrm: 'CLIENTE',
            },
            select: {
                id: true,
                nombre: true,
                activo: true,
                notasPagos: true,
                createdAt: true,
            },
        });

        return NextResponse.json(created, { status: 201 });
    } catch (error) {
        console.error('Error en POST /api/admin/api-clients:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
