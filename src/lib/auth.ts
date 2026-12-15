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
const SESION_SIGNATURE_COOKIE_NAME = 'dev-session-sig';

/**
 * Verifica si estamos en entorno de desarrollo.
 */
export function esDesarrollo(): boolean {
  return process.env.NODE_ENV === 'development';
}

/**
 * Firma simple para la cookie (solo desarrollo).
 * En producción esto se reemplaza por NextAuth/JWT real.
 */
function firmarCookie(userId: string): string {
  // Firma simple: userId + secret (solo para desarrollo)
  const secret = process.env.DEV_SESSION_SECRET || 'dev-secret-change-in-production';
  // Usamos una "firma" simple basada en hash - en dev es suficiente
  let hash = 0;
  const str = userId + secret;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(16);
}

function verificarFirma(userId: string, signature: string): boolean {
  return firmarCookie(userId) === signature;
}

/**
 * Obtiene la sesión actual leyendo la cookie httpOnly.
 * Solo funciona en entorno de desarrollo (dev-login).
 * Fuera de desarrollo devuelve null.
 */
export async function getSesionActual(): Promise<SesionUsuario | null> {
  if (!esDesarrollo()) return null;

  const cookieStore = await cookies();
  const userId = cookieStore.get(SESION_COOKIE_NAME)?.value;
  const signature = cookieStore.get(SESION_SIGNATURE_COOKIE_NAME)?.value;

  if (!userId || !signature) return null;
  if (!verificarFirma(userId, signature)) return null;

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
 * Solo funciona en desarrollo. Fuera de desarrollo no hace nada.
 */
export async function crearSesionDev(userId: string): Promise<boolean> {
  if (!esDesarrollo()) return false;

  const cookieStore = await cookies();
  const signature = firmarCookie(userId);

  cookieStore.set(SESION_COOKIE_NAME, userId, {
    httpOnly: true,
    secure: false, // en dev puede ser false
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30 días
    path: '/',
  });

  cookieStore.set(SESION_SIGNATURE_COOKIE_NAME, signature, {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30,
    path: '/',
  });

  return true;
}

/**
 * Elimina la cookie de sesión (logout).
 * Solo funciona en desarrollo.
 */
export async function destruirSesionDev(): Promise<void> {
  if (!esDesarrollo()) return;

  const cookieStore = await cookies();
  cookieStore.delete(SESION_COOKIE_NAME);
  cookieStore.delete(SESION_SIGNATURE_COOKIE_NAME);
}