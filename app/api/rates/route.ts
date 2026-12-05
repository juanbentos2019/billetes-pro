import { NextResponse } from 'next/server';

// Optamos por ISR: Next.js revalidará la caché cada 43200 segundos (12 horas)
export const revalidate = 43200;

export async function GET() {
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/USD', {
      next: { revalidate: 43200 },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch from ER-API: ${response.status}`);
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error in exchange rate proxy:', error);
    return NextResponse.json(
      { error: 'No se pudo obtener la tasa de cambio.' },
      { status: 500 }
    );
  }
}
