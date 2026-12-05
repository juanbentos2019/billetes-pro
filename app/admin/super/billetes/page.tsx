import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { todosLosBilletes } from '@/lib/billetes-data/index';
import { nombresPaises } from '@/lib/constants';
import BilletesManagerClient from './BilletesManagerClient';

export default async function AdminSuperBilletesPage() {
    const session = await getServerSession(authOptions);

    if (!session || session.error || session.user?.role !== 'SUPER_MASTER') {
        redirect('/');
    }

    const paises = Object.keys(todosLosBilletes)
        .map((key) => ({
            key,
            nombre: nombresPaises[key] || key,
        }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

    return <BilletesManagerClient paises={paises} />;
}
