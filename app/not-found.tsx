import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-[75vh] bg-slate-900 flex items-center justify-center px-4 py-20">
      <div className="max-w-md w-full text-center bg-slate-800 border border-slate-700 rounded-2xl p-8 shadow-2xl">
        <p className="text-6xl font-bold text-primary mb-4">404</p>
        <h1 className="text-2xl font-bold text-white mb-3">Página no encontrada</h1>
        <p className="text-slate-400 mb-8">
          El recurso o página que buscás no existe o fue movido.
        </p>
        <Link
          href="/"
          className="inline-block bg-primary hover:bg-white text-slate-900 font-bold py-3 px-6 rounded-xl transition-colors"
        >
          Volver al catálogo de billetes
        </Link>
      </div>
    </div>
  );
}
