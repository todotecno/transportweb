import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import type { Rol } from '@prisma/client';

export type SesionUsuario = {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
  grupoId: string | null;
};

const SESION_COOKIE_NAME = 'dev-session-user-id';

/**
 * Obtiene la sesión actual leyendo la cookie httpOnly.
 * Solo funciona en entorno de desarrollo (dev-login).
 */
export async function getSesionActual(): Promise<SesionUsuario | null> {
  const cookieStore = await cookies();
  const userId = cookieStore.get(SESION_COOKIE_NAME)?.value;

  if (!userId) return null;

  const usuario = await prisma.usuario.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      nombre: true,
      rol: true,
      grupoId: true,
    },
  });

  if (!usuario) return null;

  return {
    id: usuario.id,
    email: usuario.email,
    nombre: usuario.nombre,
    rol: usuario.rol,
    grupoId: usuario.grupoId,
  };
}

/**
 * Crea la cookie de sesión httpOnly para el usuario dado.
 * Solo usar en desarrollo (/dev-login).
 */
export async function crearSesionDev(userId: string) {
  const cookieStore = await cookies();
  cookieStore.set(SESION_COOKIE_NAME, userId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30 días
    path: '/',
  });
}

/**
 * Elimina la cookie de sesión (logout).
 */
export async function destruirSesionDev() {
  const cookieStore = await cookies();
  cookieStore.delete(SESION_COOKIE_NAME);
}

/**
 * Verifica si estamos en entorno de desarrollo.
 */
export function esDesarrollo(): boolean {
  return process.env.NODE_ENV === 'development';
}