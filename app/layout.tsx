import type { Metadata } from 'next'
import { Poppins, Roboto } from 'next/font/google'
import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import './globals.css'
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Providers from '@/components/Providers';
import ImpersonationBanner from '@/components/ImpersonationBanner';
import ExpirationAlert from '@/components/ExpirationAlert';

// Configuración de fuentes
const poppins = Poppins({
  weight: ['300', '400', '600', '700'],
  subsets: ['latin'],
  variable: '--font-poppins'
})
const roboto = Roboto({
  weight: ['300', '400', '700'],
  subsets: ['latin'],
  variable: '--font-roboto'
})

export const metadata: Metadata = {
  title: 'Billetes Vigentes del Mundo - Plataforma de Información Financiera',
  description: 'Explorador completo de billetes mundiales vigentes. Descubra y compare billetes de diferentes países, años y denominaciones.',
  keywords: 'billetes, monedas, dinero, moneda mundial, divisas, colección, numismática',
  authors: [{ name: 'Billetes del Mundo' }],
  openGraph: {
    title: 'Billetes Vigentes del Mundo - Explorador de Monedas',
    description: 'Catálogo interactivo de billetes mundiales vigentes. Compare versiones y denominaciones de diferentes países.',
    type: 'website',
    siteName: 'Billetes del Mundo',
    locale: 'es_ES',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Billetes del Mundo - Explorador de Billetes Vigentes',
    description: 'Catálogo interactivo de billetes mundiales vigentes. Compare versiones y denominaciones de diferentes países.',
    site: '@BilletesMundo',
  },
  icons: {
    icon: '/favicon.png',
  },
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const cookieStore = cookies();
  const hasSessionCookie =
    cookieStore.has('next-auth.session-token') ||
    cookieStore.has('__Secure-next-auth.session-token');

  const session = hasSessionCookie ? await getServerSession(authOptions) : null;

  return (
    <html lang="es" className={`${poppins.variable} ${roboto.variable}`}>
      <body className={poppins.className}>
        <Providers session={session}>
          <Header />
          {session && <ImpersonationBanner />}
          <main className="pt-16">
            {session && <ExpirationAlert />}
            {children}
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  )
}
