import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { resolvePaisKey, getBilletesForPais } from '@/lib/billetes-service';

export async function GET(
  request: Request,
  { params }: { params: { pais: string } }
) {
  const paisKey = resolvePaisKey(params.pais);

  if (!paisKey) {
    return NextResponse.json(
      { error: `No se encontraron billetes para el país: ${params.pais}` },
      { status: 404 }
    );
  }

  let isSuperMaster = false;
  try {
    const session = await getServerSession(authOptions);
    isSuperMaster = Boolean(session && !session.error && session.user?.role === 'SUPER_MASTER');
  } catch {
    isSuperMaster = false;
  }

  const billetesDelPais = await getBilletesForPais(paisKey, isSuperMaster);

  return NextResponse.json(billetesDelPais);
}
