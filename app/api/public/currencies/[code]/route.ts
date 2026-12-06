import { NextResponse } from 'next/server';
import {
    validateApiKey,
    recordApiUsage,
    CORS_HEADERS,
    corsPreflightResponse,
} from '@/lib/api-key';
import {
    buildCurrencyBilletesPayload,
    buildCurrencySummaryPayload,
} from '@/lib/currencies-service';

const AUTH_CACHE_HEADERS = {
    ...CORS_HEADERS,
    'Cache-Control': 'private, max-age=300, stale-while-revalidate=600',
    Vary: 'Authorization',
};

// GET /api/public/currencies/[code] — billetes vigentes por código de moneda ISO (soporta ?summary=true y ?denominacion=...)
export async function GET(request: Request, { params }: { params: { code: string } }) {
    try {
        const apiKey = await validateApiKey(request);

        if (!apiKey) {
            return NextResponse.json(
                { error: 'Unauthorized. Provide a valid Bearer API key.' },
                { status: 401, headers: CORS_HEADERS }
            );
        }

        const { searchParams } = new URL(request.url);
        const summaryOnly = searchParams.get('summary') === 'true';
        const rawDenom = searchParams.get('denominacion') || '';

        if (summaryOnly) {
            const summary = await buildCurrencySummaryPayload(params.code);
            if (!summary) {
                return NextResponse.json(
                    {
                        error: `Código de moneda no soportado o sin billetes disponibles: ${params.code}`,
                    },
                    { status: 404, headers: CORS_HEADERS }
                );
            }
            recordApiUsage(apiKey.empresaId, apiKey.id, `currencies:${summary.moneda}:summary`);
            return NextResponse.json(summary, { headers: AUTH_CACHE_HEADERS });
        }

        const payload = await buildCurrencyBilletesPayload(params.code, rawDenom);
        if (!payload) {
            return NextResponse.json(
                {
                    error: `Código de moneda no soportado o sin billetes disponibles: ${params.code}`,
                },
                { status: 404, headers: CORS_HEADERS }
            );
        }

        const endpointTag = rawDenom.trim()
            ? `currencies:${payload.moneda}:${rawDenom.trim().slice(0, 40)}`
            : `currencies:${payload.moneda}`;
        recordApiUsage(apiKey.empresaId, apiKey.id, endpointTag);

        return NextResponse.json(payload, { headers: AUTH_CACHE_HEADERS });
    } catch (error) {
        console.error('Error en GET /api/public/currencies/[code]:', error);
        return NextResponse.json(
            { error: 'Error interno del servidor' },
            { status: 500, headers: CORS_HEADERS }
        );
    }
}

export async function OPTIONS() {
    return corsPreflightResponse();
}
