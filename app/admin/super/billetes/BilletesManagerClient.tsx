'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useUI } from '@/components/UIProvider';
import type { Billete } from '@/types/billetes';

interface PaisOption {
    key: string;
    nombre: string;
}

interface BilletesManagerClientProps {
    paises: PaisOption[];
}

type FilterMode = 'all' | 'hidden' | 'custom';
type InputMode = 'file' | 'url';

function normalizeText(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

async function compressImageToWebp(file: File): Promise<File> {
    if (file.type === 'image/webp' && file.size <= 250 * 1024) {
        return file;
    }

    try {
        const bitmap = await createImageBitmap(file);
        const maxWidth = 1400;
        const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            bitmap.close();
            return file;
        }

        ctx.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();

        const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/webp', 0.85)
        );
        if (!blob || blob.size >= file.size) {
            return file;
        }

        const baseName = file.name.replace(/\.[^.]+$/, '') || 'billete';
        return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
    } catch {
        return file;
    }
}

export default function BilletesManagerClient({ paises }: BilletesManagerClientProps) {
    const { toast } = useUI();

    const defaultPais = useMemo(() => {
        const arg = paises.find((p) => p.key === 'Argentina');
        return arg ? arg.key : paises[0]?.key || '';
    }, [paises]);

    const [searchPais, setSearchPais] = useState('');
    const [selectedPais, setSelectedPais] = useState(defaultPais);
    const [filterMode, setFilterMode] = useState<FilterMode>('all');

    const [billetes, setBilletes] = useState<Billete[]>([]);
    const [loadingBilletes, setLoadingBilletes] = useState(false);
    const [togglingKey, setTogglingKey] = useState<string | null>(null);

    const [showAddForm, setShowAddForm] = useState(false);
    const [denominacion, setDenominacion] = useState('');
    const [anioEmision, setAnioEmision] = useState('');
    const [frenteMode, setFrenteMode] = useState<InputMode>('file');
    const [dorsoMode, setDorsoMode] = useState<InputMode>('file');
    const [fileFrente, setFileFrente] = useState<File | null>(null);
    const [fileDorso, setFileDorso] = useState<File | null>(null);
    const [previewFrente, setPreviewFrente] = useState<string | null>(null);
    const [previewDorso, setPreviewDorso] = useState<string | null>(null);
    const [urlFrente, setUrlFrente] = useState('');
    const [urlDorso, setUrlDorso] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const paisesFiltrados = useMemo(() => {
        const q = normalizeText(searchPais);
        if (!q) return paises;
        return paises.filter(
            (p) => normalizeText(p.nombre).includes(q) || normalizeText(p.key).includes(q)
        );
    }, [paises, searchPais]);

    useEffect(() => {
        if (paisesFiltrados.length > 0 && !paisesFiltrados.some((p) => p.key === selectedPais)) {
            setSelectedPais(paisesFiltrados[0].key);
        }
    }, [paisesFiltrados, selectedPais]);

    useEffect(() => {
        return () => {
            if (previewFrente) URL.revokeObjectURL(previewFrente);
            if (previewDorso) URL.revokeObjectURL(previewDorso);
        };
    }, [previewFrente, previewDorso]);

    const fetchBilletesPais = useCallback(async (paisKey: string) => {
        if (!paisKey) return;
        setLoadingBilletes(true);
        try {
            const res = await fetch(`/api/billetes/${encodeURIComponent(paisKey)}`, {
                cache: 'no-store',
            });
            if (!res.ok) {
                throw new Error('No se pudieron cargar los billetes del país');
            }
            const data: Billete[] = await res.json();
            setBilletes(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
            toast('Error al cargar los billetes del país seleccionado', 'error');
            setBilletes([]);
        } finally {
            setLoadingBilletes(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchBilletesPais(selectedPais);
    }, [selectedPais, fetchBilletesPais]);

    const selectedPaisNombre = useMemo(() => {
        return paises.find((p) => p.key === selectedPais)?.nombre || selectedPais;
    }, [paises, selectedPais]);

    const stats = useMemo(() => {
        let total = 0;
        let ocultos = 0;
        let custom = 0;
        for (const b of billetes) {
            for (const v of b.versiones) {
                total += 1;
                if (v.isHidden) ocultos += 1;
                if (v.isCustom) custom += 1;
            }
        }
        return { total, vigentes: total - ocultos, ocultos, custom };
    }, [billetes]);

    const billetesVisibles = useMemo(() => {
        return billetes
            .map((b) => ({
                ...b,
                versiones: b.versiones.filter((v) => {
                    if (filterMode === 'hidden') return Boolean(v.isHidden);
                    if (filterMode === 'custom') return Boolean(v.isCustom);
                    return true;
                }),
            }))
            .filter((b) => b.versiones.length > 0);
    }, [billetes, filterMode]);

    const handleToggleVisibility = async (denom: string, anio: string) => {
        const itemKey = `${denom}|||${anio}`;
        setTogglingKey(itemKey);
        try {
            const res = await fetch('/api/billetes/toggle-visibility', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    pais: selectedPais,
                    denominacion: denom,
                    anioEmision: anio,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'No se pudo cambiar la visibilidad');
            }

            setBilletes((prev) =>
                prev.map((b) =>
                    b.denominacion !== denom
                        ? b
                        : {
                              ...b,
                              versiones: b.versiones.map((v) =>
                                  v.anioEmision === anio ? { ...v, isHidden: Boolean(data.isHidden) } : v
                              ),
                          }
                )
            );
            toast(data.message || 'Visibilidad actualizada', 'success');
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Error al actualizar visibilidad', 'error');
        } finally {
            setTogglingKey(null);
        }
    };

    const handleFileSelect = async (
        side: 'frente' | 'dorso',
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        const rawFile = e.target.files?.[0];
        if (!rawFile) return;

        const compressed = await compressImageToWebp(rawFile);
        const objectUrl = URL.createObjectURL(compressed);

        if (side === 'frente') {
            if (previewFrente) URL.revokeObjectURL(previewFrente);
            setFileFrente(compressed);
            setPreviewFrente(objectUrl);
        } else {
            if (previewDorso) URL.revokeObjectURL(previewDorso);
            setFileDorso(compressed);
            setPreviewDorso(objectUrl);
        }
    };

    const resetAddForm = () => {
        setDenominacion('');
        setAnioEmision('');
        setFileFrente(null);
        setFileDorso(null);
        if (previewFrente) URL.revokeObjectURL(previewFrente);
        if (previewDorso) URL.revokeObjectURL(previewDorso);
        setPreviewFrente(null);
        setPreviewDorso(null);
        setUrlFrente('');
        setUrlDorso('');
    };

    const handleCreateBillete = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedPais || !denominacion.trim() || !anioEmision.trim()) {
            toast('Completá denominación y año/serie de emisión.', 'warning');
            return;
        }

        if (frenteMode === 'file' && !fileFrente) {
            toast('Seleccioná una imagen para el anverso (frente).', 'warning');
            return;
        }
        if (frenteMode === 'url' && !urlFrente.trim()) {
            toast('Ingresá una URL HTTPS para el anverso (frente).', 'warning');
            return;
        }
        if (dorsoMode === 'file' && !fileDorso) {
            toast('Seleccioná una imagen para el reverso (dorso).', 'warning');
            return;
        }
        if (dorsoMode === 'url' && !urlDorso.trim()) {
            toast('Ingresá una URL HTTPS para el reverso (dorso).', 'warning');
            return;
        }

        setSubmitting(true);
        try {
            const formData = new FormData();
            formData.append('pais', selectedPais);
            formData.append('denominacion', denominacion.trim());
            formData.append('anioEmision', anioEmision.trim());

            if (frenteMode === 'file' && fileFrente) {
                formData.append('fileFrente', fileFrente);
            } else {
                formData.append('urlFrente', urlFrente.trim());
            }

            if (dorsoMode === 'file' && fileDorso) {
                formData.append('fileDorso', fileDorso);
            } else {
                formData.append('urlDorso', urlDorso.trim());
            }

            const res = await fetch('/api/billetes/custom', {
                method: 'POST',
                body: formData,
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'No se pudo guardar el nuevo billete');
            }

            toast('Billete agregado correctamente al catálogo', 'success');
            resetAddForm();
            setShowAddForm(false);
            await fetchBilletesPais(selectedPais);
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Error al guardar billete', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-800 p-5 rounded-xl border border-slate-700">
                <div>
                    <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                        <span>💵</span> Gestión de Billetes
                    </h2>
                    <p className="text-sm text-slate-400 mt-1">
                        Agregá nuevas emisiones sin editar código u ocultá billetes discontinuados sin borrarlos de la base de datos.
                    </p>
                </div>
                <div className="flex flex-wrap gap-3 w-full md:w-auto">
                    <button
                        type="button"
                        onClick={() => setShowAddForm((prev) => !prev)}
                        className="flex-1 md:flex-none px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold transition shadow-lg shadow-cyan-900/30"
                    >
                        {showAddForm ? 'Cerrar formulario' : '+ Agregar nuevo billete'}
                    </button>
                    <Link
                        href="/admin/super/demo"
                        className="px-4 py-2 rounded-lg bg-purple-600/20 hover:bg-purple-600 text-purple-300 hover:text-white border border-purple-500/40 font-medium transition text-center"
                    >
                        🖥️ Ver Demo ERP
                    </Link>
                    <Link
                        href="/"
                        className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 font-medium transition text-center"
                    >
                        ← Volver al sitio
                    </Link>
                </div>
            </div>

            {/* Selector de país y filtros */}
            <div className="bg-slate-800 p-5 rounded-xl border border-slate-700 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="buscar-pais" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                            Buscar país (sin importar tildes)
                        </label>
                        <input
                            id="buscar-pais"
                            type="text"
                            value={searchPais}
                            onChange={(e) => setSearchPais(e.target.value)}
                            placeholder="Ej: Peru, Mexico, Japon, Argentina..."
                            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                        />
                    </div>
                    <div>
                        <label htmlFor="select-pais" className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                            País seleccionado ({paisesFiltrados.length} disponibles)
                        </label>
                        <select
                            id="select-pais"
                            value={selectedPais}
                            onChange={(e) => setSelectedPais(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-cyan-500"
                        >
                            {paisesFiltrados.length === 0 ? (
                                <option value="">Sin coincidencias</option>
                            ) : (
                                paisesFiltrados.map((p) => (
                                    <option key={p.key} value={p.key}>
                                        {p.nombre}
                                    </option>
                                ))
                            )}
                        </select>
                    </div>
                </div>

                {/* Stats + Filter Pills */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pt-3 border-t border-slate-700/80">
                    <div className="flex flex-wrap gap-2 text-xs font-medium">
                        <span className="px-2.5 py-1 rounded-full bg-slate-900 text-slate-300 border border-slate-700">
                            Total: <strong className="text-white">{stats.total}</strong>
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                            Vigentes: <strong>{stats.vigentes}</strong>
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
                            Ocultos: <strong>{stats.ocultos}</strong>
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                            Agregados (DB): <strong>{stats.custom}</strong>
                        </span>
                    </div>

                    <div className="flex gap-2">
                        {(
                            [
                                { id: 'all', label: 'Todos' },
                                { id: 'hidden', label: 'Solo ocultos' },
                                { id: 'custom', label: 'Solo agregados' },
                            ] as const
                        ).map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setFilterMode(tab.id)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                                    filterMode === tab.id
                                        ? 'bg-cyan-600 text-white'
                                        : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-700'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Formulario Agregar Nuevo Billete */}
            {showAddForm && (
                <form
                    onSubmit={handleCreateBillete}
                    className="bg-slate-800 p-5 rounded-xl border border-cyan-500/40 space-y-5"
                >
                    <div className="flex items-center justify-between border-b border-slate-700 pb-3">
                        <h3 className="text-lg font-bold text-white">
                            Nuevo billete para <span className="text-cyan-400">{selectedPaisNombre}</span>
                        </h3>
                        <span className="text-xs text-slate-400">Se guarda en DB + Vercel Blob</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="input-denom" className="block text-sm font-medium text-slate-300 mb-1">
                                Denominación
                            </label>
                            <input
                                id="input-denom"
                                list="denominaciones-existentes"
                                type="text"
                                required
                                value={denominacion}
                                onChange={(e) => setDenominacion(e.target.value)}
                                placeholder="Ej: 1000 Pesos o 20000 Pesos"
                                className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                            />
                            <datalist id="denominaciones-existentes">
                                {billetes.map((b) => (
                                    <option key={b.denominacion} value={b.denominacion} />
                                ))}
                            </datalist>
                            <p className="text-xs text-slate-500 mt-1">
                                Podés elegir una denominación existente para sumar una nueva serie o escribir una nueva.
                            </p>
                        </div>

                        <div>
                            <label htmlFor="input-anio" className="block text-sm font-medium text-slate-300 mb-1">
                                Año / Serie de emisión
                            </label>
                            <input
                                id="input-anio"
                                type="text"
                                required
                                value={anioEmision}
                                onChange={(e) => setAnioEmision(e.target.value)}
                                placeholder="Ej: 2024 o 2025 (Nueva Serie)"
                                className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                            />
                        </div>
                    </div>

                    {/* Frente y Dorso */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {/* Anverso */}
                        <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-700 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-bold text-slate-200">Imagen Anverso (Frente)</span>
                                <div className="flex gap-1 text-xs">
                                    <button
                                        type="button"
                                        onClick={() => setFrenteMode('file')}
                                        className={`px-2.5 py-1 rounded ${
                                            frenteMode === 'file' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400'
                                        }`}
                                    >
                                        Subir archivo
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFrenteMode('url')}
                                        className={`px-2.5 py-1 rounded ${
                                            frenteMode === 'url' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400'
                                        }`}
                                    >
                                        URL HTTPS
                                    </button>
                                </div>
                            </div>

                            {frenteMode === 'file' ? (
                                <>
                                    <input
                                        type="file"
                                        accept="image/webp,image/jpeg,image/png"
                                        onChange={(e) => handleFileSelect('frente', e)}
                                        className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-700 file:text-white hover:file:bg-slate-600 cursor-pointer"
                                    />
                                    {fileFrente && (
                                        <p className="text-xs text-emerald-400">
                                            Listo: {fileFrente.name} ({Math.round(fileFrente.size / 1024)} KB)
                                        </p>
                                    )}
                                    {previewFrente && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={previewFrente}
                                            alt="Vista previa anverso"
                                            className="w-full h-36 object-contain rounded-lg bg-slate-950 p-1 border border-slate-800"
                                        />
                                    )}
                                </>
                            ) : (
                                <input
                                    type="url"
                                    value={urlFrente}
                                    onChange={(e) => setUrlFrente(e.target.value)}
                                    placeholder="https://..."
                                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500"
                                />
                            )}
                        </div>

                        {/* Reverso */}
                        <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-700 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-bold text-slate-200">Imagen Reverso (Dorso)</span>
                                <div className="flex gap-1 text-xs">
                                    <button
                                        type="button"
                                        onClick={() => setDorsoMode('file')}
                                        className={`px-2.5 py-1 rounded ${
                                            dorsoMode === 'file' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400'
                                        }`}
                                    >
                                        Subir archivo
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDorsoMode('url')}
                                        className={`px-2.5 py-1 rounded ${
                                            dorsoMode === 'url' ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-400'
                                        }`}
                                    >
                                        URL HTTPS
                                    </button>
                                </div>
                            </div>

                            {dorsoMode === 'file' ? (
                                <>
                                    <input
                                        type="file"
                                        accept="image/webp,image/jpeg,image/png"
                                        onChange={(e) => handleFileSelect('dorso', e)}
                                        className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-700 file:text-white hover:file:bg-slate-600 cursor-pointer"
                                    />
                                    {fileDorso && (
                                        <p className="text-xs text-emerald-400">
                                            Listo: {fileDorso.name} ({Math.round(fileDorso.size / 1024)} KB)
                                        </p>
                                    )}
                                    {previewDorso && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={previewDorso}
                                            alt="Vista previa reverso"
                                            className="w-full h-36 object-contain rounded-lg bg-slate-950 p-1 border border-slate-800"
                                        />
                                    )}
                                </>
                            ) : (
                                <input
                                    type="url"
                                    value={urlDorso}
                                    onChange={(e) => setUrlDorso(e.target.value)}
                                    placeholder="https://..."
                                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500"
                                />
                            )}
                        </div>
                    </div>

                    <div className="flex justify-end gap-3">
                        <button
                            type="button"
                            onClick={() => {
                                resetAddForm();
                                setShowAddForm(false);
                            }}
                            className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 font-medium transition"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold transition"
                        >
                            {submitting ? 'Subiendo y guardando...' : 'Guardar Nuevo Billete'}
                        </button>
                    </div>
                </form>
            )}

            {/* Listado de billetes */}
            {loadingBilletes ? (
                <div className="bg-slate-800 p-10 rounded-xl border border-slate-700 text-center text-slate-400">
                    Cargando billetes de {selectedPaisNombre}...
                </div>
            ) : billetesVisibles.length === 0 ? (
                <div className="bg-slate-800 p-10 rounded-xl border border-slate-700 text-center text-slate-400">
                    No hay billetes para mostrar con el filtro actual en {selectedPaisNombre}.
                </div>
            ) : (
                <div className="space-y-4">
                    {billetesVisibles.map((billete) => (
                        <section
                            key={billete.denominacion}
                            className="bg-slate-800 p-5 rounded-xl border border-slate-700 space-y-4"
                        >
                            <div className="flex items-center justify-between border-b border-slate-700/80 pb-2">
                                <h3 className="text-lg font-bold text-white">{billete.denominacion}</h3>
                                <span className="text-xs text-slate-400">
                                    {billete.versiones.length}{' '}
                                    {billete.versiones.length === 1 ? 'emisión' : 'emisiones'}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                {billete.versiones.map((v) => {
                                    const itemKey = `${billete.denominacion}|||${v.anioEmision}`;
                                    const isToggling = togglingKey === itemKey;
                                    const isHidden = Boolean(v.isHidden);

                                    return (
                                        <div
                                            key={itemKey}
                                            className={`p-4 rounded-xl border transition flex flex-col gap-3 ${
                                                isHidden
                                                    ? 'bg-slate-900/50 border-amber-500/40 opacity-70'
                                                    : 'bg-slate-900 border-slate-700'
                                            }`}
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                    <p className="font-bold text-white">
                                                        Emisión: <span className="text-cyan-400">{v.anioEmision}</span>
                                                    </p>
                                                    <div className="flex flex-wrap gap-1.5 mt-1">
                                                        {isHidden ? (
                                                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                                                Discontinuado / Oculto
                                                            </span>
                                                        ) : (
                                                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                                                Vigente (Visible)
                                                            </span>
                                                        )}
                                                        {v.isCustom ? (
                                                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                                                                Agregado (DB)
                                                            </span>
                                                        ) : (
                                                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                                                                Catálogo base
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <button
                                                    type="button"
                                                    disabled={isToggling}
                                                    onClick={() =>
                                                        handleToggleVisibility(billete.denominacion, v.anioEmision)
                                                    }
                                                    className={`px-3.5 py-2 rounded-lg text-xs font-bold transition disabled:opacity-50 ${
                                                        isHidden
                                                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                                            : 'bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/40'
                                                    }`}
                                                >
                                                    {isToggling
                                                        ? 'Guardando...'
                                                        : isHidden
                                                          ? '👁️ Volver a mostrar'
                                                          : '🚫 Ocultar (Discontinuar)'}
                                                </button>
                                            </div>

                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="bg-slate-950 rounded-lg p-2 border border-slate-800">
                                                    <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">
                                                        Anverso
                                                    </p>
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img
                                                        src={v.imagenFrente}
                                                        alt={`${billete.denominacion} ${v.anioEmision} frente`}
                                                        loading="lazy"
                                                        className="w-full h-24 object-contain"
                                                    />
                                                </div>
                                                <div className="bg-slate-950 rounded-lg p-2 border border-slate-800">
                                                    <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">
                                                        Reverso
                                                    </p>
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img
                                                        src={v.imagenDorso}
                                                        alt={`${billete.denominacion} ${v.anioEmision} dorso`}
                                                        loading="lazy"
                                                        className="w-full h-24 object-contain"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}
