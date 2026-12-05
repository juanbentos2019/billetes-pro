'use client';

import { useState, useEffect, useRef } from 'react';
import type { FavoritoBillete, Billete } from '@/types/billetes';
import { nombresPaises } from '@/lib/constants';

interface Props {
  paisActual: string;
  billeteActual: Billete | null;
  versionActual: number;
  onSelectFavorito: (favorito: FavoritoBillete) => void;
}

export default function FavoritosManager({ paisActual, billeteActual, versionActual, onSelectFavorito }: Props) {
  const [favoritos, setFavoritos] = useState<FavoritoBillete[]>([]);
  const [mostrarFavoritos, setMostrarFavoritos] = useState(false);
  const isInitialMount = useRef(true);

  useEffect(() => {
    const favoritosGuardados = localStorage.getItem('billetesFavoritos');
    if (favoritosGuardados) {
      try {
        const favoritosParsed = JSON.parse(favoritosGuardados);
        setFavoritos(favoritosParsed);
      } catch (error) {
        console.error('Error al cargar favoritos:', error);
      }
    }
  }, []);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
    } else {
      localStorage.setItem('billetesFavoritos', JSON.stringify(favoritos));
    }
  }, [favoritos]);

  useEffect(() => {
    if (!mostrarFavoritos) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMostrarFavoritos(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mostrarFavoritos]);

  const esFavorito = () => {
    if (!paisActual || !billeteActual) return false;
    return favoritos.some(fav =>
      fav.pais === paisActual &&
      fav.denominacion === billeteActual.denominacion &&
      fav.version === versionActual
    );
  };

  const toggleFavorito = () => {
    if (!paisActual || !billeteActual) return;

    if (esFavorito()) {
      setFavoritos(favoritos.filter(fav =>
        !(fav.pais === paisActual &&
          fav.denominacion === billeteActual.denominacion &&
          fav.version === versionActual)
      ));
    } else {
      const nuevoFavorito: FavoritoBillete = {
        pais: paisActual,
        denominacion: billeteActual.denominacion,
        version: versionActual,
        fechaAgregado: new Date().toISOString()
      };
      setFavoritos([...favoritos, nuevoFavorito]);
    }
  };

  const eliminarFavorito = (e: React.MouseEvent, index: number) => {
    e.stopPropagation();
    setFavoritos(favoritos.filter((_, i) => i !== index));
  };

  const handleSelect = (favorito: FavoritoBillete) => {
    onSelectFavorito(favorito);
    setMostrarFavoritos(false);
  };

  return (
    <>
      <div className="flex gap-2">
        {billeteActual && (
          <button
            type="button"
            onClick={toggleFavorito}
            className={`px-4 py-2 rounded-lg font-semibold transition-all transform hover:scale-105 ${
              esFavorito()
                ? 'bg-red-500 hover:bg-red-600 text-white'
                : 'bg-slate-700 hover:bg-slate-600 text-white'
            }`}
            title={esFavorito() ? 'Quitar de favoritos' : 'Agregar a favoritos'}
          >
            <span className="flex items-center gap-2">
              <svg
                className="w-5 h-5"
                fill={esFavorito() ? 'currentColor' : 'none'}
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
              {esFavorito() ? 'En Favoritos' : 'Favorito'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setMostrarFavoritos(!mostrarFavoritos)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg transition-all transform hover:scale-105"
        >
          <span className="flex items-center gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
            </svg>
            Ver Favoritos ({favoritos.length})
          </span>
        </button>
      </div>

      {mostrarFavoritos && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="favoritos-modal-title"
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setMostrarFavoritos(false)}
        >
          <div
            className="bg-slate-800 rounded-lg max-w-2xl w-full max-h-[80vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-slate-700 flex justify-between items-center">
              <h3 id="favoritos-modal-title" className="text-2xl font-bold">Mis Billetes Favoritos</h3>
              <button
                type="button"
                aria-label="Cerrar favoritos"
                onClick={() => setMostrarFavoritos(false)}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {favoritos.length === 0 ? (
                <p className="text-center text-gray-400 py-8">
                  No tienes billetes en favoritos todavía.
                </p>
              ) : (
                <div className="space-y-3">
                  {favoritos.map((fav, index) => (
                    <div
                      key={index}
                      className="w-full bg-slate-700 rounded-lg p-4 flex justify-between items-center hover:bg-slate-600 transition-colors gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelect(fav)}
                        className="flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                      >
                        <h4 className="font-semibold">{nombresPaises[fav.pais] || fav.pais}</h4>
                        <p className="text-sm text-gray-400">
                          {fav.denominacion} - Versión {fav.version + 1}
                        </p>
                        <p className="text-xs text-gray-500">
                          Agregado: {new Date(fav.fechaAgregado).toLocaleDateString('es-ES')}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => eliminarFavorito(e, index)}
                        className="text-red-400 hover:text-red-300 transition-colors z-10 p-2 rounded-full hover:bg-red-500/10"
                        title="Eliminar de favoritos"
                        aria-label={`Eliminar ${fav.denominacion} de favoritos`}
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {favoritos.length > 0 && (
              <div className="p-4 border-t border-slate-700 bg-slate-900">
                <p className="text-sm text-gray-400 text-center">
                  Total: {favoritos.length} billete{favoritos.length !== 1 ? 's' : ''} favorito{favoritos.length !== 1 ? 's' : ''}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
