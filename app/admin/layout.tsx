"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Link from "next/link";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const { data: session, status } = useSession();
    const router = useRouter();

    useEffect(() => {
        if (status === "unauthenticated") {
            router.push("/");
        } else if (status === "authenticated" && (session?.error || session?.user?.role !== "SUPER_MASTER")) {
            router.push("/");
        }
    }, [status, session, router]);

    if (status === "loading") {
        return <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">Cargando acceso seguro...</div>;
    }

    if (!session || session.error || session.user.role !== "SUPER_MASTER") {
        return null;
    }

    return (
        <div className="min-h-screen bg-slate-900 text-slate-100 flex">
            {/* Sidebar de Admin */}
            <aside className="w-64 bg-slate-800 p-6 border-r border-slate-700 hidden md:block">
                <h2 className="text-2xl font-bold text-primary mb-8">Panel Admin</h2>
                <nav className="space-y-3">
                    <Link href="/admin/super/billetes" className="block px-4 py-2 rounded-lg hover:bg-slate-700 transition font-medium">
                        💵 Gestión de Billetes
                    </Link>
                    <Link href="/admin/super/demo" className="block px-4 py-2 rounded-lg hover:bg-slate-700 transition font-medium">
                        🖥️ Demo ERP (API)
                    </Link>
                    <Link href="/admin/super" className="block px-4 py-2 rounded-lg hover:bg-slate-700 transition font-medium">
                        🔑 Clientes y API Keys
                    </Link>
                    <Link href="/" className="block px-4 py-2 rounded-lg hover:bg-slate-700 transition mt-auto pt-8 border-t border-slate-700">
                        ← Volver a Billetes
                    </Link>
                </nav>
            </aside>

            {/* Contenido Principal */}
            <div className="flex-1 p-4 md:p-8 overflow-y-auto">
                <nav className="flex md:hidden flex-wrap gap-2 mb-6 pb-4 border-b border-slate-700 text-sm">
                    <Link href="/admin/super/billetes" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-medium">
                        💵 Billetes
                    </Link>
                    <Link href="/admin/super/demo" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-medium">
                        🖥️ Demo ERP
                    </Link>
                    <Link href="/admin/super" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-medium">
                        🔑 API Keys
                    </Link>
                    <Link href="/" className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 ml-auto">
                        ← Billetes
                    </Link>
                </nav>
                <header className="flex justify-between items-center mb-8 pb-4 border-b border-slate-700">
                    <div>
                        <h1 className="text-3xl font-bold">Bienvenido, {session.user.name || session.user.email}</h1>
                        <p className="text-slate-400">Acceso: <span className="text-primary font-bold">Administrador</span></p>
                    </div>
                    <div>
                        <Link href="/api/auth/signout" className="text-red-400 hover:text-red-300 font-medium">Cerrar Sesión</Link>
                    </div>
                </header>

                {children}
            </div>
        </div>
    );
}
