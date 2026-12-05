'use client';
import { SessionProvider } from 'next-auth/react';
import type { Session } from 'next-auth';
import { UIProvider } from '@/components/UIProvider';

interface Props {
  children: React.ReactNode;
  session: Session | null;
}

export default function Providers({ children, session }: Props) {
  return (
    <SessionProvider session={session} refetchOnWindowFocus={Boolean(session)}>
      <UIProvider>{children}</UIProvider>
    </SessionProvider>
  );
}
