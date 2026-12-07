import { NextResponse } from 'next/server';
import { authenticateApiRequest, recordApiUsage, CORS_HEADERS, corsPreflightResponse } from '@/lib/api-key';
import { resolvePaisKey, getBilletesForPais } from '@/lib/billetes-service';

const AUTH_CACHE_HEADERS = {
    ...CORS_HEADERS,
    'Cache-Control': 'private, max-age=300, stale-while-revalidate=600',
    'Vary': 'Authorization',
};

// GET /api/public/billetes/[pais]
export async function GET(request: Request, { params }: { params: { pais: string } }) {
    try {
        const auth = await authenticateApiRequest(request);
        if (!auth.ok) return auth.response;
        const { apiKey } = auth;

        const paisKey = resolvePaisKey(params.pais);
        if (!paisKey) {
            return NextResponse.json(
                { error: `No se encontraron billetes para el país: ${params.pais}` },
                { status: 404, headers: CORS_HEADERS }
            );
        }

        const billetesFiltrados = await getBilletesForPais(paisKey, false);

        recordApiUsage(apiKey.empresaId, apiKey.id, `billetes:${paisKey}`);

        return NextResponse.json(
            {
                fuente: 'Billetes del Mundo API v1',
                pais: paisKey,
                total: billetesFiltrados.length,
                billetes: billetesFiltrados,
            },
            { headers: AUTH_CACHE_HEADERS }
        );
    } catch (error) {
        console.error('Error en GET /api/public/billetes/[pais]:', error);
        return NextResponse.json(
            { error: 'Error interno del servidor' },
            { status: 500, headers: CORS_HEADERS }
        );
    }
}

export async function OPTIONS() {
    return corsPreflightResponse();
}
