import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';

export const authOptions: NextAuthOptions = {
    providers: [
        CredentialsProvider({
            name: 'Ingreso al Sistema',
            credentials: {
                email: { label: "Email", type: "email", placeholder: "tu@empresa.com" },
                password: { label: "Contraseña", type: "password" }
            },
            async authorize(credentials) {
                if (!credentials?.email || !credentials?.password) {
                    throw new Error('Por favor, ingresa correo y contraseña.');
                }

                const normalizedEmail = credentials.email.trim().toLowerCase();

                const user = await prisma.user.findUnique({
                    where: { email: normalizedEmail },
                    include: { empresa: { select: { nombre: true, activo: true, fechaVencimiento: true } } }
                });

                if (!user || !user.password) {
                    throw new Error('Credenciales inválidas.');
                }

                if (!user.activo) {
                    throw new Error('Cuenta desactivada. Contacta al administrador.');
                }

                // Verificar que la empresa esté activa y no vencida (excepto SUPER_MASTER)
                if (user.role !== 'SUPER_MASTER' && user.empresa) {
                    if (!user.empresa.activo) {
                        throw new Error('La empresa asociada está suspendida. Contacta a soporte.');
                    }
                    if (user.empresa.fechaVencimiento && new Date(user.empresa.fechaVencimiento) < new Date()) {
                        throw new Error('La suscripción de la empresa ha vencido. Contacta a soporte.');
                    }
                }

                // 1. Verificar si la cuenta está bloqueada temporalmente
                const now = new Date();
                if (user.lockedUntil && user.lockedUntil > now) {
                    const minutosRestantes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
                    throw new Error(`Cuenta bloqueada por múltiples intentos fallidos. Intenta de nuevo en ${minutosRestantes} minutos.`);
                }

                const isPasswordValid = await bcrypt.compare(credentials.password, user.password);

                if (!isPasswordValid) {
                    // Si el bloqueo previo ya expiró, reiniciar contador a 1
                    const lockExpired = Boolean(user.lockedUntil && user.lockedUntil <= now);
                    const updatedUser = await prisma.user.update({
                        where: { id: user.id },
                        data: lockExpired
                            ? { failedLoginAttempts: 1, lockedUntil: null }
                            : { failedLoginAttempts: { increment: 1 } },
                        select: { failedLoginAttempts: true }
                    });

                    if (updatedUser.failedLoginAttempts >= 5) {
                        await prisma.user.update({
                            where: { id: user.id },
                            data: {
                                lockedUntil: new Date(Date.now() + 5 * 60 * 1000)
                            }
                        });
                        throw new Error('Demasiados intentos incorrectos. Tu cuenta ha sido bloqueada por 5 minutos por seguridad.');
                    }

                    throw new Error('Credenciales inválidas.');
                }

                // 3. Login exitoso: Resetear los contadores
                const newLoginToken = crypto.randomUUID();

                await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        loginToken: newLoginToken,
                        failedLoginAttempts: 0,
                        lockedUntil: null,
                        lastLogin: new Date()
                    }
                });

                return {
                    id: user.id,
                    email: user.email,
                    name: user.nombre,
                    role: user.role,
                    empresaId: user.empresaId,
                    empresaNombre: user.empresa?.nombre || null,
                    empresaVencimiento: user.empresa?.fechaVencimiento ? user.empresa.fechaVencimiento.toISOString() : null,
                    loginToken: newLoginToken,
                };
            }
        })
    ],
    callbacks: {
        async jwt({ token, user }) {
            let impersonateId: string | null = null;
            try {
                const cookieStore = cookies();
                impersonateId = cookieStore.get('impersonate_empresa_id')?.value ?? null;
            } catch {
                // Prevenir fallos en contextos donde cookies() no esté disponible aún
            }

            // Si es el login inicial, 'user' estará definido
            if (user) {
                impersonateId = null;
                try {
                    const cookieStoreOnLogin = cookies();
                    if (cookieStoreOnLogin.get('impersonate_empresa_id')) {
                        cookieStoreOnLogin.delete('impersonate_empresa_id');
                    }
                } catch { /* Ignorar si no está disponible */ }

                token.role = user.role;
                token.empresaId = user.empresaId;
                token.empresaNombre = user.empresaNombre;
                // @ts-ignore
                token.empresaVencimiento = user.empresaVencimiento;
                token.id = user.id;
                token.loginToken = user.loginToken;
                token.originalRole = user.role;
                delete token.error;
            } else if (token.id) {
                // En peticiones subsecuentes, validamos contra la BD
                const dbUser = await prisma.user.findUnique({
                    where: { id: token.id as string },
                    select: {
                        loginToken: true,
                        activo: true,
                        role: true,
                        empresa: { select: { activo: true, fechaVencimiento: true } }
                    }
                });

                const empresaInvalida = dbUser && dbUser.role !== 'SUPER_MASTER' && dbUser.empresa && (
                    !dbUser.empresa.activo ||
                    (dbUser.empresa.fechaVencimiento && new Date(dbUser.empresa.fechaVencimiento) < new Date())
                );

                if (!dbUser || !dbUser.activo || dbUser.loginToken !== token.loginToken || empresaInvalida) {
                    token.error = "SessionExpired";
                }
            }

            // APLICAR MODO IMPERSONACIÓN
            if (!token.error && (token.originalRole === 'SUPER_MASTER' || token.role === 'SUPER_MASTER')) {
                if (impersonateId) {
                    const empresaTarget = await prisma.empresa.findUnique({ where: { id: impersonateId }, select: { nombre: true } });
                    if (empresaTarget) {
                        token.role = 'ADMIN_EMPRESA';
                        token.empresaId = impersonateId;
                        token.empresaNombre = empresaTarget.nombre;
                        token.isImpersonating = true;
                    } else {
                        token.role = 'SUPER_MASTER';
                        token.empresaId = null;
                        token.empresaNombre = null;
                        token.isImpersonating = false;
                        try {
                            cookies().delete('impersonate_empresa_id');
                        } catch { /* context may not allow cookie deletion here */ }
                    }
                } else {
                    token.role = 'SUPER_MASTER';
                    token.empresaId = null;
                    token.empresaNombre = null;
                    token.isImpersonating = false;
                }
            }

            return token;
        },
        async session({ session, token }) {
            if (token.error) {
                session.error = token.error as string;
                // Revocar privilegios para impedir bypass en rutas API
                if (session.user) {
                    session.user.role = '';
                    session.user.empresaId = null;
                    session.user.empresaNombre = null;
                    session.user.id = '';
                    session.user.originalRole = undefined;
                    session.user.isImpersonating = false;
                }
                return session;
            }

            if (session.user) {
                session.user.role = token.role as string;
                session.user.empresaId = token.empresaId as string | null;
                session.user.empresaNombre = token.empresaNombre as string | null;
                // @ts-ignore
                session.user.empresaVencimiento = token.empresaVencimiento as string | null;
                session.user.id = token.id as string;
                session.user.originalRole = token.originalRole as string | undefined;
                session.user.isImpersonating = (token.isImpersonating as boolean) ?? false;
            }
            return session;
        }
    },
    session: { strategy: 'jwt' },
    secret: process.env.NEXTAUTH_SECRET,
};
