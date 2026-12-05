'use client';

import Image from 'next/image';
import { nombresPaises, codigosPaises, codigosMoneda } from '@/lib/constants';

interface Props {
  pais: string | null;
  onScrollClick: () => void;
  onClose: () => void;
}

export default function InfoBoxMapa({ pais, onScrollClick, onClose }: Props) {
  if (!pais) {
    return null;
  }

  const nombre = nombresPaises[pais] || pais;
  const codigoBandera = codigosPaises[pais];
  const moneda = codigosMoneda[pais];

  return (
    <div
      role="region"
      aria-label={`País seleccionado: ${nombre}`}
      className="mt-3 w-full sm:mt-0 sm:absolute sm:top-14 sm:right-3 sm:left-auto sm:w-64 bg-slate-800/95 backdrop-blur-md border border-slate-600/80 rounded-xl p-3.5 shadow-2xl z-[1000] animate-fade-in-scale"
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {codigoBandera && (
            <Image
              src={`https://flagcdn.com/w40/${codigoBandera.toLowerCase()}.png`}
              alt={`Bandera de ${nombre}`}
              width={32}
              height={22}
              className="rounded-sm shadow shrink-0 object-cover"
            />
          )}
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-white truncate" title={nombre}>
              {nombre}
            </h3>
            {moneda && (
              <span className="inline-block text-[11px] font-semibold tracking-wide text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded mt-0.5">
                Moneda: {moneda}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar selección de país"
          title="Deseleccionar país"
          className="text-slate-400 hover:text-white hover:bg-slate-700/80 rounded-md p-1 transition-colors shrink-0 leading-none"
        >
          ✕
        </button>
      </div>

      <button
        type="button"
        onClick={onScrollClick}
        className="w-full px-3 py-2.5 sm:py-2 bg-primary hover:bg-indigo-500 text-white font-semibold rounded-lg transition-colors text-sm flex items-center justify-center gap-1.5 shadow-lg shadow-primary/25"
      >
        <span>Ver Billetes</span>
        <span aria-hidden="true">↓</span>
      </button>
    </div>
  );
}
