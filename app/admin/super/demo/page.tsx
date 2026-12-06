import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { listSupportedCurrencies } from '@/lib/currencies-service';
import ErpDemoClient from './ErpDemoClient';

export default async function AdminSuperDemoPage() {
    const session = await getServerSession(authOptions);

    if (!session || session.error || session.user?.role !== 'SUPER_MASTER') {
        redirect('/');
    }

    const currencies = listSupportedCurrencies();

    return <ErpDemoClient currencies={currencies} />;
}
