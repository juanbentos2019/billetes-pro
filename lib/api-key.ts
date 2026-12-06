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
        include: { empresa: { select: { activo: true, fechaVencimiento: true } } }
    });

    if (!apiKey || !apiKey.activo) return null;
    if (!apiKey.empresa.activo) return null;
    if (apiKey.empresa.fechaVencimiento && new Date(apiKey.empresa.fechaVencimiento) < new Date()) return null;

    prisma.apiKey
        .update({ where: { id: apiKey.id }, data: { lastUsedAt: new Date() } })
        .catch(() => {});

    return apiKey;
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
