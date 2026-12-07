import crypto from 'crypto';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const CORS_HEADERS: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
};

export function corsPreflightResponse() {
    return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function validateApiKey(request: Request) {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return null;

    const rawToken = authHeader.substring(7).trim();
    if (!rawToken) return null;

    const keyHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const apiKey = await prisma.apiKey.findUnique({
        where: { keyHash },
        include: { empresa: { select: { activo: true, fechaVencimiento: true } } },
    });

    if (!apiKey || !apiKey.activo) return null;
    if (!apiKey.empresa.activo) return null;
    if (apiKey.empresa.fechaVencimiento && new Date(apiKey.empresa.fechaVencimiento) < new Date()) {
        return null;
    }

    return apiKey;
}

export type ValidatedApiKey = NonNullable<Awaited<ReturnType<typeof validateApiKey>>>;

/**
 * Valida Bearer token + estado de empresa + límites diario y total de la API Key.
 */
export async function authenticateApiRequest(
    request: Request
): Promise<{ ok: true; apiKey: ValidatedApiKey } | { ok: false; response: NextResponse }> {
    const apiKey = await validateApiKey(request);
    if (!apiKey) {
        return {
            ok: false,
            response: NextResponse.json(
                { error: 'Unauthorized. Provide a valid Bearer API key.' },
                { status: 401, headers: CORS_HEADERS }
            ),
        };
    }

    if (apiKey.dailyLimit !== null) {
        const today = new Date().toISOString().slice(0, 10);
        const agg = await prisma.apiUsageDaily.aggregate({
            where: { apiKeyId: apiKey.id, date: today },
            _sum: { count: true },
        });
        const usedToday = agg._sum.count ?? 0;
        if (usedToday >= apiKey.dailyLimit) {
            return {
                ok: false,
                response: NextResponse.json(
                    {
                        error: `Límite diario alcanzado para esta API Key (${usedToday}/${apiKey.dailyLimit} llamadas hoy).`,
                    },
                    { status: 429, headers: CORS_HEADERS }
                ),
            };
        }
    }

    if (apiKey.totalLimit !== null) {
        const aggTotal = await prisma.apiUsageDaily.aggregate({
            where: { apiKeyId: apiKey.id },
            _sum: { count: true },
        });
        const usedTotal = aggTotal._sum.count ?? 0;
        if (usedTotal >= apiKey.totalLimit) {
            return {
                ok: false,
                response: NextResponse.json(
                    {
                        error: `Cupo total alcanzado para esta API Key (${usedTotal}/${apiKey.totalLimit} llamadas).`,
                    },
                    { status: 429, headers: CORS_HEADERS }
                ),
            };
        }
    }

    prisma.apiKey
        .update({ where: { id: apiKey.id }, data: { lastUsedAt: new Date() } })
        .catch(() => {});

    return { ok: true, apiKey };
}

/**
 * Registra de forma no bloqueante el consumo diario por API Key y endpoint.
 */
export function recordApiUsage(empresaId: string, apiKeyId: string, endpoint: string) {
    const date = new Date().toISOString().slice(0, 10);
    prisma.apiUsageDaily
        .upsert({
            where: {
                apiKeyId_date_endpoint: {
                    apiKeyId,
                    date,
                    endpoint,
                },
            },
            create: {
                empresaId,
                apiKeyId,
                date,
                endpoint,
                count: 1,
            },
            update: {
                count: { increment: 1 },
            },
        })
        .catch(() => {});
}
