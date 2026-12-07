import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { validateApiKey, CORS_HEADERS, corsPreflightResponse } from '@/lib/api-key';

export const dynamic = 'force-dynamic';

// GET /api/public/quota — consulta los límites y uso actual de la API Key (no consume cuota)
export async function GET(request: Request) {
    try {
        const apiKey = await validateApiKey(request);
        if (!apiKey) {
            return NextResponse.json(
                { error: 'Unauthorized. Provide a valid Bearer API key.' },
                { status: 401, headers: CORS_HEADERS }
            );
        }

        const today = new Date().toISOString().slice(0, 10);

        const [todayAgg, totalAgg] = await Promise.all([
            prisma.apiUsageDaily.aggregate({
                where: { apiKeyId: apiKey.id, date: today },
                _sum: { count: true },
            }),
            prisma.apiUsageDaily.aggregate({
                where: { apiKeyId: apiKey.id },
                _sum: { count: true },
            }),
        ]);

        return NextResponse.json(
            {
                label: apiKey.label,
                dailyLimit: apiKey.dailyLimit,
                usedToday: todayAgg._sum.count ?? 0,
                totalLimit: apiKey.totalLimit,
                usedTotal: totalAgg._sum.count ?? 0,
            },
            {
                headers: {
                    ...CORS_HEADERS,
                    'Cache-Control': 'no-store',
                },
            }
        );
    } catch (error) {
        console.error('Error en GET /api/public/quota:', error);
        return NextResponse.json(
            { error: 'Error interno del servidor' },
            { status: 500, headers: CORS_HEADERS }
        );
    }
}

export async function OPTIONS() {
    return corsPreflightResponse();
}
