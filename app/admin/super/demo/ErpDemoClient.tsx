'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useUI } from '@/components/UIProvider';
import type { CurrencySummary, CurrencyBilletesPayload } from '@/lib/currencies-service';

interface ErpDemoClientProps {
    currencies: CurrencySummary[];
}

const FEATURED_CODES = ['USD', 'EUR', 'BRL', 'ARS', 'UYU', 'PYG', 'CLP', 'GBP', 'CHF'];

const DEMO_RATES_UYU: Record<string, { compra: string; venta: string }> = {
    USD: { compra: '40.50', venta: '43.10' },
    EUR: { compra: '42.80', venta: '46.90' },
    BRL: { compra: '7.10', venta: '8.30' },
    ARS: { compra: '0.032', venta: '0.048' },
    UYU: { compra: '1.00', venta: '1.00' },
    PYG: { compra: '0.0049', venta: '0.0061' },
    CLP: { compra: '0.039', venta: '0.049' },
    GBP: { compra: '50.20', venta: '55.40' },
    CHF: { compra: '44.90', venta: '49.10' },
};

export default function ErpDemoClient({ currencies }: ErpDemoClientProps) {
    const { toast } = useUI();

    const [operacion, setOperacion] = useState<'COMPRA' | 'VENTA'>('COMPRA');
    const [selectedCode, setSelectedCode] = useState('USD');
    const [monto, setMonto] = useState('1000');
    const [autoLoad, setAutoLoad] = useState(true);
    const [mostrarBilletes, setMostrarBilletes] = useState(true);

    const [payload, setPayload] = useState<CurrencyBilletesPayload | null>(null);
    const [selectedDenom, setSelectedDenom] = useState<string>('');
    const [loading, setLoading] = useState(false);
    const [latencyMs, setLatencyMs] = useState<number | null>(null);
    const [httpStatus, setHttpStatus] = useState<number | null>(null);

    const [showTechPanel, setShowTechPanel] = useState(false);
    const [customApiKey, setCustomApiKey] = useState('');
    const [zoomImage, setZoomImage] = useState<{ src: string; title: string } | null>(null);

    const featuredCurrencies = useMemo(() => {
        const map = new Map(currencies.map((c) => [c.codigo, c]));
        return FEATURED_CODES.map((code) => map.get(code)).filter(
            (item): item is CurrencySummary => Boolean(item)
        );
    }, [currencies]);

    const fetchCurrencyData = useCallback(
        async (code: string) => {
            if (!code) return;
            setLoading(true);
            const t0 = performance.now();
            const trimmedKey = customApiKey.trim();

            try {
                const url = trimmedKey
                    ? `/api/public/currencies/${encodeURIComponent(code)}`
                    : `/api/admin/demo-currency/${encodeURIComponent(code)}`;

                const res = await fetch(url, {
                    cache: 'no-store',
                    headers: trimmedKey ? { Authorization: `Bearer ${trimmedKey}` } : undefined,
                });

                const elapsed = Math.round(performance.now() - t0);
                setLatencyMs(elapsed);
                setHttpStatus(res.status);

                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.error || `Error HTTP ${res.status}`);
                }

                setPayload(data);
                if (Array.isArray(data.billetes) && data.billetes.length > 0) {
                    setSelectedDenom(data.billetes[0].denominacion);
                } else {
                    setSelectedDenom('');
                }
            } catch (err) {
                setPayload(null);
                toast(
                    err instanceof Error ? err.message : 'No se pudo consultar la moneda',
                    'error'
                );
            } finally {
                setLoading(false);
            }
        },
        [customApiKey, toast]
    );

    useEffect(() => {
        if (autoLoad) {
            setMostrarBilletes(true);
            fetchCurrencyData(selectedCode);
        }
    }, [selectedCode, autoLoad, fetchCurrencyData]);

    const handleSelectCurrency = (code: string) => {
        setSelectedCode(code);
        if (!autoLoad) {
            setMostrarBilletes(false);
        }
    };

    const handleManualTrigger = () => {
        setMostrarBilletes(true);
        fetchCurrencyData(selectedCode);
    };

    const currentDenomObj = useMemo(() => {
        if (!payload?.billetes?.length) return null;
        return (
            payload.billetes.find((b) => b.denominacion === selectedDenom) ||
            payload.billetes[0]
        );
    }, [payload, selectedDenom]);

    const demoRate = DEMO_RATES_UYU[selectedCode] || { compra: '—', venta: '—' };
    const numericMonto = Number(monto) || 0;
    const activeRateNum =
        Number(operacion === 'COMPRA' ? demoRate.compra : demoRate.venta) || 0;
    const totalUyu =
        activeRateNum > 0
            ? (numericMonto * activeRateNum).toLocaleString('es-UY', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
              })
            : '—';

    const publicEndpointUrl = `/api/public/currencies/${encodeURIComponent(selectedCode)}`;

    const handleCopyCurl = async () => {
        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://billetes-pro1.vercel.app';
        const tokenPlaceholder = customApiKey.trim() || 'bdm_live_TU_API_KEY';
        const cmd = `curl -X GET "${origin}${publicEndpointUrl}" -H "Authorization: Bearer ${tokenPlaceholder}"`;
        try {
            await navigator.clipboard.writeText(cmd);
            toast('Comando cURL copiado al portapapeles', 'success');
        } catch {
            toast('No se pudo copiar al portapapeles', 'warning');
        }
    };

    return (
        <div className="space-y-6">
            {/* Barra superior */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-800 p-5 rounded-xl border border-slate-700">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded bg-purple-500/20 text-purple-300 border border-purple-500/40">
                            Simulador Privado
                        </span>
                        <h2 className="text-xl md:text-2xl font-bold text-white">
                            Demo Integración ERP (Dynatech / Caja)
                        </h2>
                    </div>
                    <p className="text-sm text-slate-400 mt-1">
                        Simula la pantalla de operación de cambio dentro del ERP: al seleccionar una moneda, se despliegan en vivo los billetes vigentes desde la API.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2 w-full md:w-auto">
                    <Link
                        href="/admin/super/billetes"
                        className="px-3.5 py-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/40 text-sm font-semibold transition"
                    >
                        💵 Ir a Gestión de Billetes
                    </Link>
                    <Link
                        href="/admin/super"
                        className="px-3.5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium transition"
                    >
                        ← Volver a Master
                    </Link>
                </div>
            </div>

            {/* Marco simulador tipo ventana ERP */}
            <div className="rounded-2xl border border-slate-600 bg-slate-950 shadow-2xl overflow-hidden">
                {/* Barra de título simulada de ventana ERP */}
                <div className="bg-slate-800 px-4 py-2.5 border-b border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-300 font-semibold">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" />
                        <span>Sistema ERP Cambiario — Ventanilla / Caja 01 (Vista Demo)</span>
                    </div>
                    <div className="flex items-center gap-3 text-slate-400">
                        {httpStatus !== null && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
                                HTTP {httpStatus} · {latencyMs ?? 0} ms
                            </span>
                        )}
                        <span className="font-mono text-[11px] text-slate-400">
                            {customApiKey.trim() ? 'Modo: API Key Real' : 'Modo: Sesión Master'}
                        </span>
                    </div>
                </div>

                {/* Cuerpo principal del ERP: izquierda operación, derecha visor integrado */}
                <div className="grid grid-cols-1 xl:grid-cols-12">
                    {/* Columna izquierda: Datos de la operación */}
                    <div className="xl:col-span-4 p-5 border-b xl:border-b-0 xl:border-r border-slate-800 bg-slate-900/70 space-y-5">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                                1. Tipo de Operación
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setOperacion('COMPRA')}
                                    className={`py-2.5 rounded-lg font-bold text-sm transition border ${
                                        operacion === 'COMPRA'
                                            ? 'bg-emerald-600 text-white border-emerald-400 shadow-lg shadow-emerald-950/50'
                                            : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                                    }`}
                                >
                                    COMPRA
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setOperacion('VENTA')}
                                    className={`py-2.5 rounded-lg font-bold text-sm transition border ${
                                        operacion === 'VENTA'
                                            ? 'bg-sky-600 text-white border-sky-400 shadow-lg shadow-sky-950/50'
                                            : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                                    }`}
                                >
                                    VENTA
                                </button>
                            </div>
                        </div>

                        <div>
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                                2. Moneda a cambiar
                            </p>
                            <div className="flex flex-wrap gap-1.5 mb-3">
                                {featuredCurrencies.map((c) => (
                                    <button
                                        key={c.codigo}
                                        type="button"
                                        onClick={() => handleSelectCurrency(c.codigo)}
                                        className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition border ${
                                            selectedCode === c.codigo
                                                ? 'bg-primary text-slate-900 border-primary'
                                                : 'bg-slate-800 text-slate-300 border-slate-700 hover:border-slate-500'
                                        }`}
                                    >
                                        {c.codigo}
                                    </button>
                                ))}
                            </div>

                            <select
                                aria-label="Seleccionar moneda ISO"
                                value={selectedCode}
                                onChange={(e) => handleSelectCurrency(e.target.value)}
                                className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-primary"
                            >
                                {currencies.map((c) => (
                                    <option key={c.codigo} value={c.codigo}>
                                        {c.codigo} — {c.nombre}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label htmlFor="demo-monto" className="block text-xs text-slate-400 mb-1">
                                    Importe ({selectedCode})
                                </label>
                                <input
                                    id="demo-monto"
                                    type="number"
                                    min="0"
                                    value={monto}
                                    onChange={(e) => setMonto(e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm font-mono"
                                />
                            </div>
                            <div>
                                <p className="text-xs text-slate-400 mb-1">Cotización ref. (UYU)</p>
                                <div className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-sm font-mono">
                                    {operacion === 'COMPRA' ? demoRate.compra : demoRate.venta}
                                </div>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex justify-between items-center">
                            <span className="text-xs text-slate-400">Equivalente estimado</span>
                            <span className="text-base font-bold font-mono text-emerald-400">
                                $ {totalUyu} UYU
                            </span>
                        </div>

                        <div className="pt-2 border-t border-slate-800 space-y-3">
                            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={autoLoad}
                                    onChange={(e) => setAutoLoad(e.target.checked)}
                                    className="rounded border-slate-600 bg-slate-800 text-primary"
                                />
                                Desplegar billetes vigentes automáticamente al elegir moneda
                            </label>

                            <button
                                type="button"
                                onClick={handleManualTrigger}
                                disabled={loading}
                                className="w-full py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold text-sm transition flex items-center justify-center gap-2"
                            >
                                <span>💵</span>
                                {loading ? 'Consultando API...' : 'Ver billetes vigentes'}
                            </button>
                        </div>
                    </div>

                    {/* Columna derecha: Módulo visual integrado dentro del ERP */}
                    <div className="xl:col-span-8 p-5 bg-slate-950 space-y-4">
                        {!mostrarBilletes ? (
                            <div className="h-full min-h-[340px] flex flex-col items-center justify-center text-center border border-dashed border-slate-800 rounded-xl p-8 text-slate-400">
                                <p className="text-base font-semibold text-slate-300">
                                    Moneda seleccionada: {selectedCode}
                                </p>
                                <p className="text-sm mt-1">
                                    Presioná <strong>&quot;Ver billetes vigentes&quot;</strong> para consultar en vivo los billetes de esta moneda.
                                </p>
                            </div>
                        ) : loading && !payload ? (
                            <div className="h-full min-h-[340px] flex items-center justify-center text-slate-400">
                                Consultando API para {selectedCode}...
                            </div>
                        ) : !payload ? (
                            <div className="h-full min-h-[340px] flex items-center justify-center text-amber-300">
                                No se pudieron obtener billetes para {selectedCode}.
                            </div>
                        ) : (
                            <>
                                {/* Cabecera del visor dentro de la pantalla del ERP */}
                                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                                    <div>
                                        <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                            <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-mono text-sm">
                                                {payload.moneda}
                                            </span>
                                            <span>{payload.nombreMoneda}</span>
                                        </h3>
                                        <p className="text-xs text-slate-400 mt-0.5">
                                            Catálogo referencia: {payload.paisNombre} ·{' '}
                                            <strong className="text-emerald-400">
                                                {payload.totalDenominaciones} denominaciones vigentes
                                            </strong>
                                        </p>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setShowTechPanel((prev) => !prev)}
                                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition"
                                    >
                                        {showTechPanel ? 'Ocultar detalle API' : 'Ver Request / JSON API'}
                                    </button>
                                </div>

                                {/* Selector de denominaciones */}
                                <div className="flex flex-wrap gap-2">
                                    {payload.billetes.map((b) => {
                                        const active = currentDenomObj?.denominacion === b.denominacion;
                                        return (
                                            <button
                                                key={b.denominacion}
                                                type="button"
                                                onClick={() => setSelectedDenom(b.denominacion)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition border ${
                                                    active
                                                        ? 'bg-cyan-600 text-white border-cyan-400'
                                                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                                                }`}
                                            >
                                                {b.denominacion}
                                                <span className="ml-1.5 opacity-75 font-normal">
                                                    ({b.versiones.length})
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Emisiones vigentes de la denominación elegida */}
                                {currentDenomObj && (
                                    <div className="space-y-4">
                                        {currentDenomObj.versiones.map((ver, idx) => (
                                            <div
                                                key={`${currentDenomObj.denominacion}-${ver.anioEmision}-${idx}`}
                                                className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3"
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <span className="text-sm font-bold text-white">
                                                        {currentDenomObj.denominacion} — Serie / Emisión{' '}
                                                        <span className="text-cyan-400">{ver.anioEmision}</span>
                                                    </span>
                                                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                                        Vigente para recepción en caja
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setZoomImage({
                                                                src: ver.imagenFrente,
                                                                title: `${currentDenomObj.denominacion} (${ver.anioEmision}) — Anverso`,
                                                            })
                                                        }
                                                        className="bg-slate-950 rounded-lg p-3 border border-slate-800 hover:border-cyan-500/60 transition text-left group"
                                                    >
                                                        <div className="flex justify-between items-center mb-1.5">
                                                            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                                                                Anverso (Frente)
                                                            </span>
                                                            <span className="text-[11px] text-cyan-400 opacity-0 group-hover:opacity-100 transition">
                                                                Ampliar
                                                            </span>
                                                        </div>
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={ver.imagenFrente}
                                                            alt={`${currentDenomObj.denominacion} ${ver.anioEmision} anverso`}
                                                            className="w-full h-40 object-contain"
                                                        />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setZoomImage({
                                                                src: ver.imagenDorso,
                                                                title: `${currentDenomObj.denominacion} (${ver.anioEmision}) — Reverso`,
                                                            })
                                                        }
                                                        className="bg-slate-950 rounded-lg p-3 border border-slate-800 hover:border-cyan-500/60 transition text-left group"
                                                    >
                                                        <div className="flex justify-between items-center mb-1.5">
                                                            <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                                                                Reverso (Dorso)
                                                            </span>
                                                            <span className="text-[11px] text-cyan-400 opacity-0 group-hover:opacity-100 transition">
                                                                Ampliar
                                                            </span>
                                                        </div>
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={ver.imagenDorso}
                                                            alt={`${currentDenomObj.denominacion} ${ver.anioEmision} reverso`}
                                                            className="w-full h-40 object-contain"
                                                        />
                                                    </button>
                                                </div>

                                                {ver.infoSec && (
                                                    <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1">
                                                        <p className="font-bold text-amber-300">
                                                            🛡️ {ver.infoSec.titulo}
                                                        </p>
                                                        {ver.infoSec.contenido && (
                                                            <p className="text-slate-200">{ver.infoSec.contenido}</p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Panel técnico colapsable para mostrar al equipo de ingeniería de Dynatech */}
            {showTechPanel && (
                <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 space-y-4">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                        <div>
                            <h3 className="text-base font-bold text-white">
                                Inspector Técnico de Integración (API v1)
                            </h3>
                            <p className="text-xs text-slate-400">
                                Endpoint real que consumirá Dynatech desde su ERP. Podés pegar una API Key real para probar el conteo en vivo.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={handleCopyCurl}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white transition"
                        >
                            Copiar comando cURL
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 font-mono text-cyan-300 break-all">
                            GET {publicEndpointUrl}
                        </div>
                        <input
                            type="password"
                            value={customApiKey}
                            onChange={(e) => setCustomApiKey(e.target.value)}
                            placeholder="Opcional: pegar bdm_live_... para probar Bearer real"
                            className="bg-slate-950 px-3 py-2 rounded-lg border border-slate-700 text-white placeholder-slate-500 font-mono"
                        />
                    </div>

                    <pre className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs text-emerald-300 overflow-x-auto max-h-80">
                        {JSON.stringify(payload, null, 2)}
                    </pre>
                </div>
            )}

            {/* Modal simple de zoom para cajero */}
            {zoomImage && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
                    onClick={() => setZoomImage(null)}
                >
                    <div
                        className="bg-slate-900 border border-slate-700 rounded-2xl max-w-4xl w-full p-4 space-y-3"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex justify-between items-center">
                            <h4 className="font-bold text-white text-sm md:text-base">
                                {zoomImage.title}
                            </h4>
                            <button
                                type="button"
                                onClick={() => setZoomImage(null)}
                                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
                            >
                                Cerrar ✕
                            </button>
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={zoomImage.src}
                            alt={zoomImage.title}
                            className="w-full max-h-[75vh] object-contain rounded-lg bg-slate-950 p-2"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
