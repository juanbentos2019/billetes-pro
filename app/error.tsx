'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Error en aplicación:', error);
  }, [error]);

  return (
    <div className="min-h-[75vh] bg-slate-900 flex items-center justify-center px-4 py-20">
      <div className="max-w-md w-full text-center bg-slate-800 border border-slate-700 rounded-2xl p-8 shadow-2xl">
        <h1 className="text-2xl font-bold text-white mb-3">Ocurrió un error inesperado</h1>
        <p className="text-slate-400 mb-8 text-sm">
          Tuvimos un problema al cargar esta sección. Podés reintentar o volver al inicio.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => reset()}
            className="bg-primary hover:bg-white text-slate-900 font-bold py-2.5 px-6 rounded-xl transition-colors"
          >
            Reintentar
          </button>
          <Link
            href="/"
            className="bg-slate-700 hover:bg-slate-600 text-white font-semibold py-2.5 px-6 rounded-xl transition-colors"
          >
            Ir al Inicio
          </Link>
        </div>
      </div>
    </div>
  );
}
