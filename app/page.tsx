// app/page.tsx
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import Link from "next/link";
import HomeClient from "./HomeClient";
import { todosLosBilletes } from "@/lib/billetes-data/index";
import { resolvePaisKey } from "@/lib/billetes-service";

function getCatalogStats() {
  const paises = Object.keys(todosLosBilletes);
  const totalPaises = paises.length;
  const totalBilletes = paises.reduce((sum, pais) => {
    return sum + todosLosBilletes[pais].reduce((s, b) => s + (b.versiones?.length || 1), 0);
  }, 0);
  const monedasUnicas = new Set(
    paises.map((pais) => {
      const primerBillete = todosLosBilletes[pais][0];
      if (!primerBillete) return pais;
      const denom = primerBillete.denominacion;
      const match = denom.match(/\d+\s+(.+)/);
      return match ? match[1] : denom;
    })
  ).size;

  return { totalPaises, totalBilletes, monedasUnicas };
}

export default async function Home({
  searchParams,
}: {
  searchParams?: { pais?: string | string[] };
}) {
  const session = await getServerSession(authOptions);
  const stats = getCatalogStats();
  const paisesConBilletes = Object.keys(todosLosBilletes);

  const rawPais = Array.isArray(searchParams?.pais) ? searchParams.pais[0] : searchParams?.pais;
  const initialPais = rawPais ? resolvePaisKey(rawPais) || "" : "";

  // Si el usuario es ADMIN_EMPRESA, mostramos un aviso con acceso rápido al panel
  if (session && !session.error && session.user?.role === "ADMIN_EMPRESA") {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-slate-800 border border-slate-700 p-8 rounded-2xl max-w-xl text-center shadow-2xl">
          <div className="w-16 h-16 bg-primary/20 text-primary rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-white mb-4">Acceso de Gestión Operativa</h1>
          <p className="text-slate-300 mb-6 leading-relaxed">
            Estimado Administrador, ha iniciado sesión con un perfil de <span className="text-primary font-semibold">Gestión de Empresa y API</span>.
          </p>
          <Link
            href="/admin/empresa"
            className="inline-block bg-primary text-slate-900 font-bold py-3 px-8 rounded-xl hover:bg-white transition-colors"
          >
            Acceder a mi Panel de Control
          </Link>
        </div>
      </div>
    );
  }

  return <HomeClient stats={stats} paisesConBilletes={paisesConBilletes} initialPais={initialPais} />;
}
