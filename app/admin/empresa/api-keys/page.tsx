'use client';

import { useState, useEffect, useCallback } from 'react';
import { useUI } from '@/components/UIProvider';

interface ApiKey {
    id: string;
    label: string;
    keyPrefix: string;
    activo: boolean;
    lastUsedAt: string | null;
    createdAt: string;
}

export default function ApiKeysPage() {
    const { toast, confirm } = useUI();
    const [keys, setKeys] = useState<ApiKey[]>([]);
    const [loading, setLoading] = useState(true);
    const [creating, setCreating] = useState(false);
    const [newLabel, setNewLabel] = useState('');
    const [newKey, setNewKey] = useState<string | null>(null); // token mostrado una sola vez

    const fetchKeys = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/api-keys');
            if (res.ok) setKeys(await res.json());
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchKeys(); }, [fetchKeys]);

    const handleCreate = async () => {
        if (!newLabel.trim()) { toast('Ingresá un nombre para la clave.', 'warning'); return; }
        setCreating(true);
        try {
            const res = await fetch('/api/admin/api-keys', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ label: newLabel.trim() })
            });
            if (res.ok) {
                const data = await res.json();
                setNewKey(data.rawToken);
                setNewLabel('');
                fetchKeys();
            } else {
                toast('Error al crear la clave.', 'error');
            }
        } finally {
            setCreating(false);
        }
    };

    const handleDelete = async (key: ApiKey) => {
        const ok = await confirm({ title: 'Eliminar clave', message: `¿Eliminar la clave "${key.label}"? Esta acción no se puede deshacer.`, variant: 'danger' });
        if (!ok) return;
        const res = await fetch(`/api/admin/api-keys/${key.id}`, { method: 'DELETE' });
        if (res.ok) { toast('Clave eliminada.', 'success'); fetchKeys(); }
        else toast('Error al eliminar.', 'error');
    };

    const handleToggle = async (key: ApiKey) => {
        const res = await fetch(`/api/admin/api-keys/${key.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ activo: !key.activo })
        });
        if (res.ok) { toast(key.activo ? 'Clave desactivada.' : 'Clave activada.', 'success'); fetchKeys(); }
        else toast('Error al actualizar.', 'error');
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        toast('✅ Copiado al portapapeles', 'success');
    };

    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
                <h2 className="text-2xl font-bold text-white mb-1">🔑 API Keys</h2>
                <p className="text-slate-400 text-sm">
                    Generá claves de acceso para que sitios o servicios externos puedan consumir los billetes de tu empresa via API.
                </p>
                <div className="mt-3 p-3 bg-slate-900/60 border border-slate-700 rounded-lg">
                    <p className="text-xs text-slate-400 font-mono">
                        <span className="text-emerald-400">GET</span>{' '}
                        <span className="text-slate-300">/api/public/billetes</span>
                        {'  '}
                        <span className="text-slate-500">{'// lista de países'}</span>
                    </p>
                    <p className="text-xs text-slate-400 font-mono mt-1">
                        <span className="text-emerald-400">GET</span>{' '}
                        <span className="text-slate-300">/api/public/billetes/<strong className="text-amber-400">{'{pais}'}</strong></span>
                        {'  '}
                        <span className="text-slate-500">{'// billetes de un país'}</span>
                    </p>
                    <p className="text-xs text-slate-500 font-mono mt-2">
                        Authorization: Bearer <span className="text-primary">bdm_live_xxx...</span>
                    </p>
                </div>
            </div>

            {/* Crear nueva clave */}
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
                <h3 className="text-lg font-bold text-white mb-4">Crear nueva clave</h3>
                <div className="flex gap-3">
                    <input
                        type="text"
                        value={newLabel}
                        onChange={e => setNewLabel(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleCreate()}
                        placeholder='Ej: "Mi widget de cotizaciones"'
                        className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:ring-2 focus:ring-primary outline-none text-sm"
                    />
                    <button
                        onClick={handleCreate}
                        disabled={creating}
                        className="px-5 py-2.5 bg-primary hover:bg-primary/80 text-white font-bold rounded-lg transition disabled:opacity-50 text-sm flex items-center gap-2"
                    >
                        {creating ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : '+ Generar'}
                    </button>
                </div>
            </div>

            {/* Mostrar nueva key generada (solo una vez) */}
            {newKey && (
                <div className="bg-emerald-900/30 border border-emerald-500/40 rounded-xl p-5">
                    <div className="flex items-start gap-3">
                        <span className="text-2xl">🎉</span>
                        <div className="flex-1 min-w-0">
                            <p className="text-emerald-400 font-bold mb-1">¡Clave generada! Copiála ahora — no se mostrará de nuevo.</p>
                            <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 mt-2">
                                <code className="text-sm text-primary flex-1 break-all select-all">{newKey}</code>
                                <button onClick={() => copyToClipboard(newKey)} className="shrink-0 text-slate-400 hover:text-white transition">
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                                </button>
                            </div>
                        </div>
                        <button onClick={() => setNewKey(null)} className="text-slate-500 hover:text-slate-300">✕</button>
                    </div>
                </div>
            )}

            {/* Lista de claves */}
            <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-700">
                    <h3 className="font-bold text-white">Claves activas</h3>
                </div>
                {loading ? (
                    <div className="p-8 text-center text-slate-500 text-sm">Cargando...</div>
                ) : keys.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 text-sm">No hay claves generadas todavía.</div>
                ) : (
                    <div className="divide-y divide-slate-700">
                        {keys.map(key => (
                            <div key={key.id} className="px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                                        <span className="font-medium text-white">{key.label}</span>
                                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${key.activo ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-red-500/20 text-red-400 border-red-500/30'}`}>
                                            {key.activo ? 'ACTIVA' : 'DESACTIVADA'}
                                        </span>
                                    </div>
                                    <p className="text-xs font-mono text-slate-500">{key.keyPrefix}</p>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Creada: {new Date(key.createdAt).toLocaleDateString('es-AR')}
                                        {key.lastUsedAt && (
                                            <> · Último uso: {new Date(key.lastUsedAt).toLocaleString('es-AR')}</>
                                        )}
                                        {!key.lastUsedAt && <> · Nunca usada</>}
                                    </p>
                                </div>
                                <div className="flex gap-2 shrink-0">
                                    <button
                                        onClick={() => handleToggle(key)}
                                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-600 bg-slate-700/50 hover:bg-slate-600 text-slate-300 transition"
                                    >
                                        {key.activo ? 'Desactivar' : 'Activar'}
                                    </button>
                                    <button
                                        onClick={() => handleDelete(key)}
                                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-800/50 bg-red-900/20 hover:bg-red-900/40 text-red-400 transition"
                                    >
                                        Eliminar
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Ejemplo de uso */}
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
                <h3 className="font-bold text-white mb-3">Ejemplo de consumo</h3>
                <pre className="bg-slate-900 rounded-lg p-4 text-xs text-slate-300 overflow-x-auto">{`// JavaScript / fetch
const response = await fetch(
  'https://tu-dominio.com/api/public/billetes/argentina',
  {
    headers: {
      'Authorization': 'Bearer bdm_live_TU_API_KEY'
    }
  }
);
const data = await response.json();
// data.billetes → array con todos los billetes del país`}</pre>
            </div>
        </div>
    );
}
