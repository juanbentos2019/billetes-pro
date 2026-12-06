import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';

export default async function AdminIndexPage() {
    const session = await getServerSession(authOptions);

    if (!session || session.error || session.user?.role !== 'SUPER_MASTER') {
        redirect('/');
    }

    redirect('/admin/super/billetes');
}
