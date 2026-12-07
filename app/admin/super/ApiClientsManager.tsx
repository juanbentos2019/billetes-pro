'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useUI } from '@/components/UIProvider';

interface ApiKeyItem {
    id: string;
    label: string;
    keyPrefix: string;
    activo: boolean;
    dailyLimit: number | null;
    totalLimit: number | null;
    usedToday: number;
    usedTotal: number;
    lastUsedAt: string | null;
    createdAt: string;
}

interface UsageLogItem {
    id: string;
    date: string;
    endpoint: string;
    count: number;
    apiKey: {
        id: string;
        label: string;
        keyPrefix: string;
    };
}

function formatUsageEndpoint(endpoint: string): string {
    const parts = endpoint.split(':');
    if (parts[0] === 'currencies') {
        if (parts[1] === 'list') return 'Listado de monedas';
        if (parts[2] === 'summary') return `${parts[1]} · Lista de denominaciones`;
        if (parts[2]) return `${parts[1]} · ${parts[2]}`;
        return `${parts[1]} · Todas las denominaciones`;
    }
    if (parts[0] === 'billetes') {
        return parts[1] === 'list' ? 'Listado de países' : `País: ${parts[1]}`;
    }
    return endpoint;
}

interface ApiClientItem {
    id: string;
    nombre: string;
    activo: boolean;
    notasPagos: string | null;
    createdAt: string;
    totalCalls: number;
    calls30d: number;
    apiKeys: ApiKeyItem[];
}

export default function ApiClientsManager() {
    const { toast, confirm } = useUI();

    const [clients, setClients] = useState<ApiClientItem[]>([]);
    const [loading, setLoading] = useState(true);

    const [newName, setNewName] = useState('');
    const [newNotes, setNewNotes] = useState('');
    const [creatingClient, setCreatingClient] = useState(false);

    const [keyLabels, setKeyLabels] = useState<Record<string, string>>({});
    const [keyDailyLimits, setKeyDailyLimits] = useState<Record<string, string>>({});
    const [keyTotalLimits, setKeyTotalLimits] = useState<Record<string, string>>({});
    const [creatingKeyFor, setCreatingKeyFor] = useState<string | null>(null);

    const [editingLimitsFor, setEditingLimitsFor] = useState<string | null>(null);
    const [editDailyValue, setEditDailyValue] = useState('');
    const [editTotalValue, setEditTotalValue] = useState('');

    const [revealedToken, setRevealedToken] = useState<{
        clientName: string;
        label: string;
        token: string;
    } | null>(null);

    const [usageByClient, setUsageByClient] = useState<Record<string, UsageLogItem[]>>({});
    const [openUsageFor, setOpenUsageFor] = useState<Record<string, boolean>>({});
    const [loadingUsageFor, setLoadingUsageFor] = useState<string | null>(null);

    const toggleUsageDetail = async (clientId: string) => {
        const isOpen = Boolean(openUsageFor[clientId]);
        if (isOpen) {
            setOpenUsageFor((prev) => ({ ...prev, [clientId]: false }));
            return;
        }

        setOpenUsageFor((prev) => ({ ...prev, [clientId]: true }));
        setLoadingUsageFor(clientId);
        try {
            const res = await fetch(
                `/api/admin/api-usage?empresaId=${encodeURIComponent(clientId)}&days=30`,
                { cache: 'no-store' }
            );
            if (!res.ok) throw new Error();
            const data = await res.json();
            setUsageByClient((prev) => ({
                ...prev,
                [clientId]: Array.isArray(data.logs) ? data.logs : [],
            }));
        } catch {
            toast('No se pudo cargar el detalle de consumo', 'error');
        } finally {
            setLoadingUsageFor(null);
        }
    };

    const fetchClients = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/api-clients', { cache: 'no-store' });
            if (!res.ok) throw new Error('Error al cargar clientes');
            const data = await res.json();
            setClients(Array.isArray(data) ? data : []);
        } catch {
            toast('No se pudieron cargar los clientes API', 'error');
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchClients();
    }, [fetchClients]);

    const handleCreateClient = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newName.trim()) {
            toast('Ingresá el nombre del cliente.', 'warning');
            return;
        }
        setCreatingClient(true);
        try {
            const res = await fetch('/api/admin/api-clients', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nombre: newName.trim(),
                    notasPagos: newNotes.trim(),
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'No se pudo crear el cliente');

            toast(`Cliente "${data.nombre}" creado`, 'success');
            setNewName('');
            setNewNotes('');
            await fetchClients();
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Error al crear cliente', 'error');
        } finally {
            setCreatingClient(false);
        }
    };

    const handleToggleClient = async (client: ApiClientItem) => {
        try {
            const res = await fetch(`/api/admin/api-clients/${client.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ activo: !client.activo }),
            });
            if (!res.ok) throw new Error('No se pudo actualizar el estado');
            toast(
                !client.activo
                    ? `Acceso reactivado para "${client.nombre}"`
                    : `Acceso pausado para "${client.nombre}"`,
                'success'
            );
            await fetchClients();
        } catch {
            toast('Error al cambiar estado del cliente', 'error');
        }
    };

    const handleDeleteClient = async (client: ApiClientItem) => {
        const ok = await confirm({
            title: 'Eliminar cliente API',
            message: `¿Eliminar a "${client.nombre}" junto con sus ${client.apiKeys.length} clave(s) API? Dejarán de funcionar inmediatamente.`,
            confirmLabel: 'Eliminar',
            variant: 'danger',
        });
        if (!ok) return;

        try {
            const res = await fetch(`/api/admin/api-clients/${client.id}`, {
                method: 'DELETE',
            });
            if (!res.ok) throw new Error('No se pudo eliminar');
            toast('Cliente eliminado', 'success');
            await fetchClients();
        } catch {
            toast('Error al eliminar cliente', 'error');
        }
    };

    const handleCreateKey = async (client: ApiClientItem) => {
        const label = (keyLabels[client.id] || '').trim();
        if (!label) {
            toast('Escribí un nombre o etiqueta para la nueva API Key.', 'warning');
            return;
        }

        const rawDaily = (keyDailyLimits[client.id] || '').trim();
        const rawTotal = (keyTotalLimits[client.id] || '').trim();

        setCreatingKeyFor(client.id);
        try {
            const res = await fetch('/api/admin/api-keys', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    empresaId: client.id,
                    label,
                    dailyLimit: rawDaily ? Number(rawDaily) : null,
                    totalLimit: rawTotal ? Number(rawTotal) : null,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'No se pudo generar la API Key');

            setRevealedToken({
                clientName: client.nombre,
                label: data.label,
                token: data.rawToken,
            });
            setKeyLabels((prev) => ({ ...prev, [client.id]: '' }));
            setKeyDailyLimits((prev) => ({ ...prev, [client.id]: '' }));
            setKeyTotalLimits((prev) => ({ ...prev, [client.id]: '' }));
            toast('API Key generada. Copiala ahora porque no se vuelve a mostrar.', 'success');
            await fetchClients();
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Error al generar clave', 'error');
        } finally {
            setCreatingKeyFor(null);
        }
    };

    const startEditLimits = (k: ApiKeyItem) => {
        setEditingLimitsFor(k.id);
        setEditDailyValue(k.dailyLimit !== null ? String(k.dailyLimit) : '');
        setEditTotalValue(k.totalLimit !== null ? String(k.totalLimit) : '');
    };

    const saveLimits = async (keyId: string) => {
        try {
            const res = await fetch(`/api/admin/api-keys/${keyId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    dailyLimit: editDailyValue.trim() ? Number(editDailyValue.trim()) : null,
                    totalLimit: editTotalValue.trim() ? Number(editTotalValue.trim()) : null,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'No se pudieron actualizar los límites');

            toast('Límites actualizados', 'success');
            setEditingLimitsFor(null);
            await fetchClients();
        } catch (err) {
            toast(err instanceof Error ? err.message : 'Error al guardar límites', 'error');
        }
    };

    const handleToggleKey = async (key: ApiKeyItem) => {
        try {
            const res = await fetch(`/api/admin/api-keys/${key.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ activo: !key.activo }),
            });
            if (!res.ok) throw new Error();
            toast(!key.activo ? 'Clave activada' : 'Clave pausada', 'success');
            await fetchClients();
        } catch {
            toast('Error al actualizar la API Key', 'error');
        }
    };

    const handleDeleteKey = async (key: ApiKeyItem) => {
        const ok = await confirm({
            title: 'Revocar API Key',
            message: `¿Eliminar definitivamente la clave "${key.label}" (${key.keyPrefix})?`,
            confirmLabel: 'Revocar',
            variant: 'danger',
        });
        if (!ok) return;

        try {
            const res = await fetch(`/api/admin/api-keys/${key.id}`, {
                method: 'DELETE',
            });
            if (!res.ok) throw new Error();
            toast('API Key revocada', 'success');
            await fetchClients();
        } catch {
            toast('Error al revocar la API Key', 'error');
        }
    };

    const copyToken = async (token: string) => {
        try {
            await navigator.clipboard.writeText(token);
            toast('API Key copiada al portapapeles', 'success');
        } catch {
            toast('No se pudo copiar automáticamente', 'warning');
        }
    };

    return (
        <div className="space-y-6">
            {/* Cabecera */}
            <div className="bg-slate-800 p-5 rounded-xl border border-slate-700">
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                    <span>🔑</span> Clientes y API Keys
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                    Creá clientes para darles acceso a la API (<code className="text-cyan-400">/api/public/currencies/*</code>), definí cuántas llamadas permitís por clave y revisá sus consultas.
                </p>
            </div>

            {/* Banner con token recién generado (mostrado una sola vez) */}
            {revealedToken && (
                <div className="bg-emerald-950/70 border border-emerald-500/60 rounded-xl p-5 space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                        <p className="text-sm font-bold text-emerald-300">
                            Nueva API Key generada para {revealedToken.clientName} ({revealedToken.label})
                        </p>
                        <button
                            type="button"
                            onClick={() => setRevealedToken(null)}
                            className="text-xs text-slate-300 hover:text-white"
                        >
                            Cerrar ✕
                        </button>
                    </div>
                    <p className="text-xs text-emerald-200/80">
                        Copiala y guardala ahora: por seguridad no se almacena en texto plano y no podrás volver a verla.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <code className="flex-1 bg-slate-950 border border-emerald-500/40 rounded-lg px-3 py-2 text-xs text-emerald-300 font-mono break-all">
                            {revealedToken.token}
                        </code>
                        <button
                            type="button"
                            onClick={() => copyToken(revealedToken.token)}
                            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                        >
                            Copiar clave
                        </button>
                    </div>
                </div>
            )}

            {/* Formulario Nuevo Cliente */}
            <form
                onSubmit={handleCreateClient}
                className="bg-slate-800 p-5 rounded-xl border border-slate-700 space-y-4"
            >
                <h3 className="text-base font-bold text-white">+ Nuevo Cliente API</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="Nombre del cliente o software ERP"
                        className="px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                    <input
                        type="text"
                        value={newNotes}
                        onChange={(e) => setNewNotes(e.target.value)}
                        placeholder="Notas / acuerdo comercial (opcional)"
                        className="px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                    <button
                        type="submit"
                        disabled={creatingClient}
                        className="px-4 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold text-sm transition"
                    >
                        {creatingClient ? 'Creando...' : 'Crear Cliente'}
                    </button>
                </div>
            </form>

            {/* Listado de Clientes */}
            {loading ? (
                <div className="bg-slate-800 p-8 rounded-xl border border-slate-700 text-center text-slate-400">
                    Cargando clientes...
                </div>
            ) : clients.length === 0 ? (
                <div className="bg-slate-800 p-8 rounded-xl border border-slate-700 text-center text-slate-400">
                    Todavía no tenés clientes API registrados. Creá el primero arriba para emitir su API Key.
                </div>
            ) : (
                <div className="space-y-4">
                    {clients.map((client) => (
                        <section
                            key={client.id}
                            className="bg-slate-800 p-5 rounded-xl border border-slate-700 space-y-4"
                        >
                            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pb-3 border-b border-slate-700">
                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h3 className="text-lg font-bold text-white">{client.nombre}</h3>
                                        <span
                                            className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                                                client.activo
                                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                            }`}
                                        >
                                            {client.activo ? 'Activo' : 'Pausado'}
                                        </span>
                                    </div>
                                    {client.notasPagos && (
                                        <p className="text-xs text-slate-400 mt-1">{client.notasPagos}</p>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300">
                                        Últ. 30 días:{' '}
                                        <strong className="text-cyan-400">
                                            {client.calls30d.toLocaleString('es-UY')}
                                        </strong>
                                    </span>
                                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300">
                                        Total histórico:{' '}
                                        <strong className="text-white">
                                            {client.totalCalls.toLocaleString('es-UY')}
                                        </strong>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => toggleUsageDetail(client.id)}
                                        className="px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/40 font-semibold transition"
                                    >
                                        {openUsageFor[client.id] ? 'Ocultar detalle' : '📊 Ver detalle'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleToggleClient(client)}
                                        className={`px-3 py-1.5 rounded-lg font-semibold transition border ${
                                            client.activo
                                                ? 'bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white border-amber-500/40'
                                                : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500'
                                        }`}
                                    >
                                        {client.activo ? 'Pausar acceso' : 'Reactivar'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteClient(client)}
                                        className="px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 font-semibold transition"
                                    >
                                        Eliminar
                                    </button>
                                </div>
                            </div>

                            {/* Crear clave con límites configurables */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                <input
                                    type="text"
                                    autoComplete="off"
                                    value={keyLabels[client.id] || ''}
                                    onChange={(e) =>
                                        setKeyLabels((prev) => ({
                                            ...prev,
                                            [client.id]: e.target.value,
                                        }))
                                    }
                                    placeholder="Etiqueta de clave (obligatorio, ej: Sandbox 10/día)"
                                    className="sm:col-span-5 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500"
                                />
                                <input
                                    type="number"
                                    min="1"
                                    value={keyDailyLimits[client.id] || ''}
                                    onChange={(e) =>
                                        setKeyDailyLimits((prev) => ({
                                            ...prev,
                                            [client.id]: e.target.value,
                                        }))
                                    }
                                    placeholder="Límite diario (vacío = ilimitado)"
                                    className="sm:col-span-3 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500"
                                />
                                <input
                                    type="number"
                                    min="1"
                                    value={keyTotalLimits[client.id] || ''}
                                    onChange={(e) =>
                                        setKeyTotalLimits((prev) => ({
                                            ...prev,
                                            [client.id]: e.target.value,
                                        }))
                                    }
                                    placeholder="Cupo total (vacío = ilimitado)"
                                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder-slate-500"
                                />
                                <button
                                    type="button"
                                    disabled={creatingKeyFor === client.id}
                                    onClick={() => handleCreateKey(client)}
                                    className="sm:col-span-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition"
                                >
                                    {creatingKeyFor === client.id ? 'Generando...' : '+ Generar API Key'}
                                </button>
                            </div>

                            {/* Claves emitidas */}
                            {client.apiKeys.length === 0 ? (
                                <p className="text-xs text-slate-500">
                                    Sin API Keys generadas todavía para este cliente.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {client.apiKeys.map((k) => (
                                        <div
                                            key={k.id}
                                            className="bg-slate-900 px-3.5 py-2.5 rounded-lg border border-slate-700/80 text-xs space-y-2"
                                        >
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                                <div className="space-y-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="font-bold text-white">{k.label}</span>
                                                        <code className="text-cyan-400 font-mono">
                                                            {k.keyPrefix}
                                                        </code>
                                                        <span
                                                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                                k.activo
                                                                    ? 'bg-emerald-500/20 text-emerald-300'
                                                                    : 'bg-slate-700 text-slate-400'
                                                            }`}
                                                        >
                                                            {k.activo ? 'Activa' : 'Pausada'}
                                                        </span>
                                                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
                                                            Hoy:{' '}
                                                            <strong className="text-white">
                                                                {k.usedToday}
                                                                {k.dailyLimit !== null ? ` / ${k.dailyLimit}` : ' (sin límite)'}
                                                            </strong>
                                                        </span>
                                                        {k.totalLimit !== null && (
                                                            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
                                                                Cupo:{' '}
                                                                <strong className="text-white">
                                                                    {k.usedTotal} / {k.totalLimit}
                                                                </strong>
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-slate-500">
                                                        Último uso:{' '}
                                                        {k.lastUsedAt
                                                            ? new Date(k.lastUsedAt).toLocaleString('es-UY')
                                                            : 'Sin uso aún'}
                                                    </p>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            editingLimitsFor === k.id
                                                                ? setEditingLimitsFor(null)
                                                                : startEditLimits(k)
                                                        }
                                                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-600 font-semibold transition"
                                                    >
                                                        {editingLimitsFor === k.id ? 'Cancelar' : 'Editar límites'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleKey(k)}
                                                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 font-semibold transition"
                                                    >
                                                        {k.activo ? 'Pausar' : 'Activar'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteKey(k)}
                                                        className="px-2.5 py-1 rounded bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 font-semibold transition"
                                                    >
                                                        Revocar
                                                    </button>
                                                </div>
                                            </div>

                                            {editingLimitsFor === k.id && (
                                                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={editDailyValue}
                                                        onChange={(e) => setEditDailyValue(e.target.value)}
                                                        placeholder="Límite diario (vacío = ilimitado)"
                                                        className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-white text-xs w-48"
                                                    />
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={editTotalValue}
                                                        onChange={(e) => setEditTotalValue(e.target.value)}
                                                        placeholder="Cupo total (vacío = ilimitado)"
                                                        className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 text-white text-xs w-48"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => saveLimits(k.id)}
                                                        className="px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs transition"
                                                    >
                                                        Guardar límites
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Detalle diario de consumo */}
                            {openUsageFor[client.id] && (
                                <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                                            Detalle de consultas (últimos 30 días)
                                        </h4>
                                        <span className="text-[11px] text-slate-500">
                                            Incluye resumen de moneda y billete consultado
                                        </span>
                                    </div>

                                    {loadingUsageFor === client.id ? (
                                        <p className="text-xs text-slate-400">Cargando detalle...</p>
                                    ) : (usageByClient[client.id] || []).length === 0 ? (
                                        <p className="text-xs text-slate-500">
                                            Sin consultas registradas en los últimos 30 días.
                                        </p>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left text-xs">
                                                <thead>
                                                    <tr className="border-b border-slate-800 text-slate-400">
                                                        <th className="py-1.5 pr-3 font-semibold">Fecha</th>
                                                        <th className="py-1.5 pr-3 font-semibold">Clave</th>
                                                        <th className="py-1.5 pr-3 font-semibold">Consulta / Billete</th>
                                                        <th className="py-1.5 text-right font-semibold">Llamadas</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-800/70">
                                                    {(usageByClient[client.id] || []).map((log) => (
                                                        <tr key={log.id} className="text-slate-200">
                                                            <td className="py-1.5 pr-3 font-mono text-slate-400">
                                                                {log.date}
                                                            </td>
                                                            <td className="py-1.5 pr-3">
                                                                {log.apiKey.label}
                                                            </td>
                                                            <td className="py-1.5 pr-3 text-cyan-300">
                                                                {formatUsageEndpoint(log.endpoint)}
                                                            </td>
                                                            <td className="py-1.5 text-right font-bold text-white">
                                                                {log.count.toLocaleString('es-UY')}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>
                            )}
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}
