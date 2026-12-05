const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
    const email = (process.env.SEED_MASTER_EMAIL || 'juanbentosportfolio@gmail.com').trim().toLowerCase();
    const rawPassword = process.env.SEED_MASTER_PASSWORD;
    const nombre = process.env.SEED_MASTER_NAME || 'Juan B';

    if (!rawPassword) {
        throw new Error('Definí SEED_MASTER_PASSWORD en el entorno antes de ejecutar este script.');
    }

    const hashedPassword = await bcrypt.hash(rawPassword, 10);

    const superMaster = await prisma.user.upsert({
        where: { email },
        update: {
            password: hashedPassword,
            nombre,
            role: 'SUPER_MASTER',
            activo: true,
        },
        create: {
            email,
            password: hashedPassword,
            nombre,
            role: 'SUPER_MASTER',
            activo: true,
        },
    });

    console.log('--- USUARIO MASTER LISTO ---');
    console.log('Email:', superMaster.email);
    console.log('Rol:', superMaster.role);
    console.log('Activo:', superMaster.activo);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
