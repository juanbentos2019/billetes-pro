import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import {
    buildCurrencyBilletesPayload,
    buildCurrencySummaryPayload,
} from '@/lib/currencies-service';

export const dynamic = 'force-dynamic';

// GET /api/admin/demo-currency/[code] — endpoint interno para el simulador ERP (solo SUPER_MASTER)
export async function GET(request: Request, { params }: { params: { code: string } }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.error) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }
        if (session.user?.role !== 'SUPER_MASTER') {
            return NextResponse.json({ error: 'Permisos insuficientes' }, { status: 403 });
        }

        const { searchParams } = new URL(request.url);
        const summaryOnly = searchParams.get('summary') === 'true';
        const rawDenom = searchParams.get('denominacion') || '';

        if (summaryOnly) {
            const summary = await buildCurrencySummaryPayload(params.code);
            if (!summary) {
                return NextResponse.json(
                    { error: `Código de moneda no soportado: ${params.code}` },
                    { status: 404 }
                );
            }
            return NextResponse.json(summary, {
                headers: { 'Cache-Control': 'no-store, private' },
            });
        }

        const payload = await buildCurrencyBilletesPayload(params.code, rawDenom);
        if (!payload) {
            return NextResponse.json(
                { error: `Código de moneda no soportado: ${params.code}` },
                { status: 404 }
            );
        }

        return NextResponse.json(payload, {
            headers: { 'Cache-Control': 'no-store, private' },
        });
    } catch (error) {
        console.error('Error en GET /api/admin/demo-currency/[code]:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
