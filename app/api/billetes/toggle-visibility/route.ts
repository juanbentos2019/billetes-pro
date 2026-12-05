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
        const { pais, denominacion, anioEmision } = body;

        if (!pais || !denominacion || !anioEmision) {
            return NextResponse.json({ error: 'Faltan parámetros requeridos (pais, denominacion, anioEmision)' }, { status: 400 });
        }

        const paisNormalizado = resolvePaisKey(String(pais)) || String(pais);

        const billeteExistente = await prisma.billeteOculto.findUnique({
            where: {
                pais_denominacion_anioEmision: {
                    pais: paisNormalizado,
                    denominacion,
                    anioEmision
                }
            }
        });

        if (billeteExistente) {
            await prisma.billeteOculto.delete({
                where: { id: billeteExistente.id }
            });
            revalidateTag('billetes');
            return NextResponse.json({ success: true, isHidden: false, message: 'Billete re-activado y ahora visible para todos' });
        } else {
            await prisma.billeteOculto.create({
                data: {
                    pais: paisNormalizado,
                    denominacion,
                    anioEmision
                }
            });
            revalidateTag('billetes');
            return NextResponse.json({ success: true, isHidden: true, message: 'Billete ocultado exitosamente para cajeros' });
        }

    } catch (error) {
        console.error('Error al hacer toggle en visibilidad de billete:', error);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
