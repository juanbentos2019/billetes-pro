import { NextResponse } from 'next/server';
import { todosLosBilletes } from '@/lib/billetes-data/index';
import { validateApiKey, recordApiUsage, CORS_HEADERS, corsPreflightResponse } from '@/lib/api-key';

// GET /api/public/billetes — lista de todos los países disponibles
export async function GET(request: Request) {
    try {
        const apiKey = await validateApiKey(request);

        if (!apiKey) {
            return NextResponse.json(
                { error: 'Unauthorized. Provide a valid Bearer API key.' },
                { status: 401, headers: CORS_HEADERS }
            );
        }

        const paises = Object.keys(todosLosBilletes).map((pais) => ({
            pais,
            totalBilletes: todosLosBilletes[pais].length,
            endpoint: `/api/public/billetes/${encodeURIComponent(pais)}`,
        }));

        recordApiUsage(apiKey.empresaId, apiKey.id, 'billetes:list');

        return NextResponse.json(
            {
                fuente: 'Billetes del Mundo API v1',
                totalPaises: paises.length,
                paises,
            },
            { headers: CORS_HEADERS }
        );
    } catch (error) {
        console.error('Error en GET /api/public/billetes:', error);
        return NextResponse.json(
            { error: 'Error interno del servidor' },
            { status: 500, headers: CORS_HEADERS }
        );
    }
}

export async function OPTIONS() {
    return corsPreflightResponse();
}
