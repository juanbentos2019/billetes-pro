// app/page.tsx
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
  const stats = getCatalogStats();
  const paisesConBilletes = Object.keys(todosLosBilletes);

  const rawPais = Array.isArray(searchParams?.pais) ? searchParams.pais[0] : searchParams?.pais;
  const initialPais = rawPais ? resolvePaisKey(rawPais) || "" : "";

  return <HomeClient stats={stats} paisesConBilletes={paisesConBilletes} initialPais={initialPais} />;
}
