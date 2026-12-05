import { unstable_cache } from 'next/cache';
import prisma from '@/lib/prisma';
import { todosLosBilletes } from '@/lib/billetes-data/index';
import type { Billete } from '@/types/billetes';

const PAIS_ALIASES: Record<string, string> = {
    'costa rica': 'CostaRica',
    'dominicana': 'Republica Dominicana',
    'bosnia y herzegovina': 'Bosnia',
    'butan': 'Bhutan',
    'kirguistan': 'Kyrgyzstan',
    'srilanka': 'Sri Lanka',
    'tayikistan': 'Tajikistan',
    'guayana francesa': 'Guyana Francesa',
    'somalilandia': 'Somaliland',
    'comoras': 'Comoros',
};

const paisKeyLookup = new Map<string, string>();
for (const key of Object.keys(todosLosBilletes)) {
    paisKeyLookup.set(key.toLowerCase(), key);
}

export function resolvePaisKey(rawPais: string): string | null {
    const decoded = decodeURIComponent(rawPais).trim();
    if (todosLosBilletes[decoded]) return decoded;
    const lower = decoded.toLowerCase();
    return paisKeyLookup.get(lower) ?? PAIS_ALIASES[lower] ?? null;
}

const getCachedPaisMetadata = unstable_cache(
    async (paisKey: string) => {
        const [billetesOcultos, infoBilletes, billetesCustom] = await Promise.all([
            prisma.billeteOculto.findMany({ where: { pais: paisKey } }),
            prisma.billeteInfo.findMany({ where: { pais: paisKey } }),
            prisma.billeteCustom.findMany({
                where: { pais: paisKey },
                orderBy: { createdAt: 'asc' },
            }),
        ]);
        return { billetesOcultos, infoBilletes, billetesCustom };
    },
    ['billetes-pais-metadata-v2'],
    { revalidate: 300, tags: ['billetes'] }
);

export async function getBilletesForPais(
    paisKey: string,
    includeHidden = false
): Promise<Billete[]> {
    const billetesBase = todosLosBilletes[paisKey] || [];
    if (billetesBase.length === 0) return [];

    try {
        const { billetesOcultos, infoBilletes, billetesCustom } = includeHidden
            ? {
                billetesOcultos: await prisma.billeteOculto.findMany({ where: { pais: paisKey } }),
                infoBilletes: await prisma.billeteInfo.findMany({ where: { pais: paisKey } }),
                billetesCustom: await prisma.billeteCustom.findMany({
                    where: { pais: paisKey },
                    orderBy: { createdAt: 'asc' },
                }),
            }
            : await getCachedPaisMetadata(paisKey);

        if (
            billetesOcultos.length === 0 &&
            infoBilletes.length === 0 &&
            billetesCustom.length === 0
        ) {
            return billetesBase;
        }

        const hiddenSignatures = new Set(
            billetesOcultos.map((b) => `${b.denominacion}|||${b.anioEmision}`)
        );

        const infoMap = new Map<string, (typeof infoBilletes)[number]>();
        for (const info of infoBilletes) {
            infoMap.set(`${info.denominacion}|||${info.anioEmision}`, info);
        }

        // Clonar base para fusionar versiones custom sin mutar el módulo
        const billetesCombinados: Billete[] = billetesBase.map((b) => ({
            ...b,
            versiones: b.versiones.map((v) => ({ ...v })),
        }));

        for (const custom of billetesCustom) {
            const targetDenom = custom.denominacion.trim();
            const existing = billetesCombinados.find(
                (b) => b.denominacion.toLowerCase() === targetDenom.toLowerCase()
            );
            const customVersion = {
                anioEmision: custom.anioEmision,
                imagenFrente: custom.imagenFrente,
                imagenDorso: custom.imagenDorso,
                isHidden: !custom.activo,
                isCustom: true,
            };

            if (existing) {
                const alreadyExists = existing.versiones.some(
                    (v) => v.anioEmision === custom.anioEmision
                );
                if (!alreadyExists) {
                    existing.versiones.push(customVersion);
                }
            } else {
                billetesCombinados.push({
                    denominacion: targetDenom,
                    versiones: [customVersion],
                });
            }
        }

        const billetesProcesados: Billete[] = [];

        for (const billete of billetesCombinados) {
            const versionesProcesadas = billete.versiones.map((version) => {
                const signature = `${billete.denominacion}|||${version.anioEmision}`;
                const isHidden = Boolean(version.isHidden) || hiddenSignatures.has(signature);
                const infoAdicional = infoMap.get(signature);

                const versionModificada = { ...version };
                if (isHidden) {
                    versionModificada.isHidden = true;
                }
                if (infoAdicional) {
                    versionModificada.infoSec = {
                        titulo: infoAdicional.titulo,
                        contenido: infoAdicional.contenido ?? undefined,
                        detalles: Array.isArray(infoAdicional.detalles)
                            ? (infoAdicional.detalles as { imagen: string; texto: string }[])
                            : [],
                    };
                }
                return versionModificada;
            });

            if (includeHidden) {
                billetesProcesados.push({
                    ...billete,
                    versiones: versionesProcesadas,
                });
            } else {
                const versionesPublicas = versionesProcesadas.filter((v) => !v.isHidden);
                if (versionesPublicas.length > 0) {
                    billetesProcesados.push({
                        ...billete,
                        versiones: versionesPublicas,
                    });
                }
            }
        }

        return billetesProcesados;
    } catch (e) {
        console.error('Error al procesar visibilidad e info extra de billetes', e);
        return billetesBase;
    }
}
