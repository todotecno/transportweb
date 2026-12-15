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
 * Firma HMAC-SHA256 para la cookie (solo desarrollo).
 * En producción esto se reemplaza por NextAuth/JWT real.
 * 
 * ADVERTENCIA: El secreto DEV_SESSION_SECRET debe ser configurado en .env
 * y NO debe estar en el repositorio. En producción se usará NextAuth.
 */
async function firmarCookie(userId: string): Promise<string> {
  const secret = process.env.DEV_SESSION_SECRET;
  if (!secret) {
    throw new Error('DEV_SESSION_SECRET no configurado. Defínalo en .env (mínimo 32 caracteres).');
  }
  // HMAC-SHA256 usando Web Crypto API (disponible en Edge/Node 18+)
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(userId));
  return Buffer.from(signature).toString('hex');
}

async function verificarFirma(userId: string, signature: string): Promise<boolean> {
  const expected = await firmarCookie(userId);
  // Comparación en tiempo constante para evitar timing attacks
  if (expected.length !== signature.length) return false;
  let result = 0;
  for (let i = 0; i < expected.length; i++) {
    result |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  return result === 0;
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
  if (!(await verificarFirma(userId, signature))) return null;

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
  const signature = await firmarCookie(userId);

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