import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { resolvePaisKey, getBilletesForPais } from '@/lib/billetes-service';

const PUBLIC_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
};

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, private',
};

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
  const cookieHeader = request.headers.get('cookie') || '';
  if (
    cookieHeader.includes('next-auth.session-token') ||
    cookieHeader.includes('__Secure-next-auth.session-token')
  ) {
    try {
      const session = await getServerSession(authOptions);
      isSuperMaster = Boolean(session && !session.error && session.user?.role === 'SUPER_MASTER');
    } catch {
      isSuperMaster = false;
    }
  }

  const billetesDelPais = await getBilletesForPais(paisKey, isSuperMaster);

  return NextResponse.json(billetesDelPais, {
    headers: isSuperMaster ? PRIVATE_NO_STORE_HEADERS : PUBLIC_CACHE_HEADERS,
  });
}
