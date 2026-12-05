import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { resolvePaisKey } from '@/lib/billetes-service';

export async function POST(req: Request) {
    try {
        const session = await getServerSession(authOptions);

        if (!session || session.error) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }
        if (session.user.role !== 'SUPER_MASTER') {
            return NextResponse.json({ error: 'Permisos insuficientes' }, { status: 403 });
        }

        const body = await req.json();
        const { pais, denominacion, anioEmision, titulo, contenido, detalles } = body;

        if (!pais || !denominacion || !anioEmision || !titulo) {
            return NextResponse.json({ error: 'Faltan parámetros requeridos (país, denominación, año de emisión, título)' }, { status: 400 });
        }

        const paisNormalizado = resolvePaisKey(String(pais)) || String(pais);

        const infoBillete = await prisma.billeteInfo.upsert({
            where: {
                pais_denominacion_anioEmision: {
                    pais: paisNormalizado,
                    denominacion,
                    anioEmision
                }
            },
            update: {
                titulo,
                contenido: contenido || null,
                detalles: detalles || []
            },
            create: {
                pais: paisNormalizado,
                denominacion,
                anioEmision,
                titulo,
                contenido: contenido || null,
                detalles: detalles || []
            }
        });

        revalidateTag('billetes');

        return NextResponse.json({ success: true, info: infoBillete, message: 'Información de seguridad guardada exitosamente' });

    } catch (error) {
        console.error('Error al guardar información de billete:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
