import { codigosMoneda, nombresPaises } from '@/lib/constants';
import { todosLosBilletes } from '@/lib/billetes-data/index';
import { getBilletesForPais } from '@/lib/billetes-service';
import type { Billete } from '@/types/billetes';

/**
 * País canónico para monedas compartidas por varios países.
 * Garantiza que consultar USD o EUR devuelva los billetes principales oficiales.
 */
const CURRENCY_CANONICAL_PAIS: Record<string, string> = {
    USD: 'USA',
    EUR: 'Alemania',
    XOF: 'Senegal',
    XAF: 'Camerun',
    DKK: 'Dinamarca',
    MAD: 'Marruecos',
    SOS: 'Somalia',
    TRY: 'Turquia',
};

const CURRENCY_NAMES_ES: Record<string, string> = {
    USD: 'Dólar estadounidense',
    EUR: 'Euro',
    UYU: 'Peso uruguayo',
    ARS: 'Peso argentino',
    BRL: 'Real brasileño',
    PYG: 'Guaraní paraguayo',
    CLP: 'Peso chileno',
    PEN: 'Sol peruano',
    BOB: 'Boliviano',
    COP: 'Peso colombiano',
    VES: 'Bolívar venezolano',
    MXN: 'Peso mexicano',
    CAD: 'Dólar canadiense',
    GBP: 'Libra esterlina',
    CHF: 'Franco suizo',
    JPY: 'Yen japonés',
    CNY: 'Yuan chino',
    AUD: 'Dólar australiano',
    NZD: 'Dólar neozelandés',
    SEK: 'Corona sueca',
    NOK: 'Corona noruega',
    DKK: 'Corona danesa',
    PLN: 'Zloty polaco',
    CZK: 'Corona checa',
    HUF: 'Forinto húngaro',
    RUB: 'Rublo ruso',
    TRY: 'Lira turca',
    ZAR: 'Rand sudafricano',
    ILS: 'Nuevo shéquel israelí',
    AED: 'Dírham de los Emiratos Árabes Unidos',
    SAR: 'Riyal saudí',
    INR: 'Rupia india',
    KRW: 'Won surcoreano',
    HKD: 'Dólar de Hong Kong',
    SGD: 'Dólar de Singapur',
    THB: 'Baht tailandés',
    XOF: 'Franco CFA de África Occidental',
    XAF: 'Franco CFA de África Central',
};

export interface ResolvedCurrency {
    code: string;
    paisKey: string;
    paisNombre: string;
    currencyName: string;
}

export interface CurrencySummary {
    codigo: string;
    nombre: string;
    paisReferencia: string;
    paisNombre: string;
    totalDenominaciones: number;
    endpoint: string;
}

const currencyLookup = new Map<string, ResolvedCurrency>();

for (const [paisKey, rawCode] of Object.entries(codigosMoneda)) {
    const code = rawCode.trim().toUpperCase();
    if (!todosLosBilletes[paisKey] || todosLosBilletes[paisKey].length === 0) {
        continue;
    }

    const canonicalKey = CURRENCY_CANONICAL_PAIS[code];
    const existing = currencyLookup.get(code);

    if (!existing || paisKey === canonicalKey) {
        const paisNombre = nombresPaises[paisKey] || paisKey;
        currencyLookup.set(code, {
            code,
            paisKey,
            paisNombre,
            currencyName: CURRENCY_NAMES_ES[code] || `Moneda de ${paisNombre} (${code})`,
        });
    }
}

export function normalizeFilterText(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

export function resolvePaisByCurrency(rawCode: string): ResolvedCurrency | null {
    const code = decodeURIComponent(rawCode).trim().toUpperCase();
    if (!code) return null;
    return currencyLookup.get(code) ?? null;
}

export function listSupportedCurrencies(): CurrencySummary[] {
    return Array.from(currencyLookup.values())
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((entry) => ({
            codigo: entry.code,
            nombre: entry.currencyName,
            paisReferencia: entry.paisKey,
            paisNombre: entry.paisNombre,
            totalDenominaciones: todosLosBilletes[entry.paisKey]?.length ?? 0,
            endpoint: `/api/public/currencies/${entry.code}`,
        }));
}

export interface CurrencyBilletesPayload {
    fuente: string;
    moneda: string;
    nombreMoneda: string;
    paisReferencia: string;
    paisNombre: string;
    totalDenominaciones: number;
    billetes: Billete[];
}

export interface CurrencyDenominationItem {
    denominacion: string;
    totalVersiones: number;
    endpoint: string;
}

export interface CurrencySummaryPayload {
    fuente: string;
    moneda: string;
    nombreMoneda: string;
    paisReferencia: string;
    paisNombre: string;
    totalDenominaciones: number;
    denominaciones: CurrencyDenominationItem[];
}

function matchesDenominacion(billeteDenom: string, filter: string): boolean {
    const normDenom = normalizeFilterText(billeteDenom);
    if (normDenom === filter) return true;
    const escaped = filter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const boundaryRegex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`);
    return boundaryRegex.test(normDenom);
}

export async function buildCurrencyBilletesPayload(
    rawCode: string,
    rawDenomFilter = ''
): Promise<CurrencyBilletesPayload | null> {
    const resolved = resolvePaisByCurrency(rawCode);
    if (!resolved) return null;

    const billetesVigentes = await getBilletesForPais(resolved.paisKey, false);
    const denomFilter = normalizeFilterText(rawDenomFilter);

    let billetes = billetesVigentes;
    if (denomFilter) {
        const exactMatches = billetesVigentes.filter(
            (b) => normalizeFilterText(b.denominacion) === denomFilter
        );
        billetes =
            exactMatches.length > 0
                ? exactMatches
                : billetesVigentes.filter((b) => matchesDenominacion(b.denominacion, denomFilter));
    }

    return {
        fuente: 'Billetes del Mundo API v1',
        moneda: resolved.code,
        nombreMoneda: resolved.currencyName,
        paisReferencia: resolved.paisKey,
        paisNombre: resolved.paisNombre,
        totalDenominaciones: billetes.length,
        billetes,
    };
}

export async function buildCurrencySummaryPayload(
    rawCode: string
): Promise<CurrencySummaryPayload | null> {
    const resolved = resolvePaisByCurrency(rawCode);
    if (!resolved) return null;

    const billetesVigentes = await getBilletesForPais(resolved.paisKey, false);

    return {
        fuente: 'Billetes del Mundo API v1',
        moneda: resolved.code,
        nombreMoneda: resolved.currencyName,
        paisReferencia: resolved.paisKey,
        paisNombre: resolved.paisNombre,
        totalDenominaciones: billetesVigentes.length,
        denominaciones: billetesVigentes.map((b) => ({
            denominacion: b.denominacion,
            totalVersiones: b.versiones.length,
            endpoint: `/api/public/currencies/${resolved.code}?denominacion=${encodeURIComponent(b.denominacion)}`,
        })),
    };
}
