import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import ApiClientsManager from './ApiClientsManager';

export default async function AdminSuperPage() {
    const session = await getServerSession(authOptions);

    if (!session || session.error || session.user?.role !== 'SUPER_MASTER') {
        redirect('/');
    }

    return <ApiClientsManager />;
}
