import { NextResponse } from 'next/server';
import {
    validateApiKey,
    recordApiUsage,
    CORS_HEADERS,
    corsPreflightResponse,
} from '@/lib/api-key';
import { listSupportedCurrencies, normalizeFilterText } from '@/lib/currencies-service';

const AUTH_CACHE_HEADERS = {
    ...CORS_HEADERS,
    'Cache-Control': 'private, max-age=300, stale-while-revalidate=600',
    Vary: 'Authorization',
};

// GET /api/public/currencies — lista todos los códigos de moneda ISO disponibles (opcional ?q=)
export async function GET(request: Request) {
    try {
        const apiKey = await validateApiKey(request);

        if (!apiKey) {
            return NextResponse.json(
                { error: 'Unauthorized. Provide a valid Bearer API key.' },
                { status: 401, headers: CORS_HEADERS }
            );
        }

        const { searchParams } = new URL(request.url);
        const rawQuery = searchParams.get('q') || '';
        const q = normalizeFilterText(rawQuery);

        const allCurrencies = listSupportedCurrencies();
        const monedas = q
            ? allCurrencies.filter(
                  (m) =>
                      normalizeFilterText(m.codigo).includes(q) ||
                      normalizeFilterText(m.nombre).includes(q) ||
                      normalizeFilterText(m.paisNombre).includes(q)
              )
            : allCurrencies;

        recordApiUsage(apiKey.empresaId, apiKey.id, 'currencies:list');

        return NextResponse.json(
            {
                fuente: 'Billetes del Mundo API v1',
                totalMonedas: monedas.length,
                monedas,
            },
            { headers: AUTH_CACHE_HEADERS }
        );
    } catch (error) {
        console.error('Error en GET /api/public/currencies:', error);
        return NextResponse.json(
            { error: 'Error interno del servidor' },
            { status: 500, headers: CORS_HEADERS }
        );
    }
}

export async function OPTIONS() {
    return corsPreflightResponse();
}
