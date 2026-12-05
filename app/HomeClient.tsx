'use client';

import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';

import Hero from '@/components/Hero';
import BilleteSelector from '@/components/BilleteSelector';
import InfoBoxMapa from '@/components/InfoBoxMapa';

const MapaMundial = dynamic(() => import('@/components/MapaMundialClient'), {
    ssr: false,
    loading: () => <div className="h-[380px] sm:h-[500px] lg:h-[600px] w-full bg-slate-800 animate-pulse rounded-lg" />
});

interface HomeClientProps {
    stats: {
        totalPaises: number;
        totalBilletes: number;
        monedasUnicas: number;
    };
    paisesConBilletes: string[];
    initialPais?: string;
}

export default function HomeClient({ stats, paisesConBilletes, initialPais = '' }: HomeClientProps) {
    const [paisSeleccionado, setPaisSeleccionado] = useState<string>(initialPais);
    const hasAutoScrolledRef = useRef(false);

    const handleScrollToBilletes = () => {
        document.getElementById('billetes-section')?.scrollIntoView({ behavior: 'smooth' });
    };

    // Sincronizar selección con query param ?pais=... para enlaces compartibles y recarga
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const url = new URL(window.location.href);
        if (paisSeleccionado) {
            url.searchParams.set('pais', paisSeleccionado);
        } else {
            url.searchParams.delete('pais');
        }
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }, [paisSeleccionado]);

    // Si llega desde un enlace compartido (/?pais=Argentina), desplazar suavemente al catálogo
    useEffect(() => {
        if (initialPais && !hasAutoScrolledRef.current) {
            hasAutoScrolledRef.current = true;
            document.getElementById('billetes-section')?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [initialPais]);

    return (
        <div>
            <section>
                <Hero
                    totalPaises={stats.totalPaises}
                    totalBilletes={stats.totalBilletes}
                    monedasUnicas={stats.monedasUnicas}
                />
            </section>

            <section
                id="mapa-section"
                className="py-8 md:py-12 bg-slate-900 scroll-mt-16"
            >
                <div className="container mx-auto px-4">
                    <h2 className="text-2xl sm:text-3xl font-bold text-center mb-4 sm:mb-8 text-primary">
                        Selecciona un País en el Mapa
                    </h2>
                    <div className="relative">
                        <MapaMundial
                            paisesConBilletes={paisesConBilletes}
                            onPaisSeleccionado={setPaisSeleccionado}
                            paisSeleccionado={paisSeleccionado}
                            onPaisDobleClick={(pais) => {
                                setPaisSeleccionado(pais);
                                handleScrollToBilletes();
                            }}
                        />
                        <InfoBoxMapa
                            pais={paisSeleccionado}
                            onScrollClick={handleScrollToBilletes}
                            onClose={() => setPaisSeleccionado('')}
                        />
                    </div>
                </div>
            </section>

            <section
                id="billetes-section"
                className="py-10 md:py-12 bg-slate-800 scroll-mt-16 flex flex-col justify-center"
            >
                <div className="container mx-auto px-4">
                    <BilleteSelector
                        paisSeleccionado={paisSeleccionado}
                        setPaisSeleccionado={setPaisSeleccionado}
                    />
                </div>
            </section>
        </div>
    );
}
