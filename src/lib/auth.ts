import { cookies } from 'next/headers';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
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

// Track if we've already warned about missing/invalid secret (avoid log spam)
let devSecretWarned = false;

/**
 * Verifica si estamos en entorno de desarrollo.
 */
export function esDesarrollo(): boolean {
  return process.env.NODE_ENV === 'development';
}

/**
 * Obtiene y valida el secreto de desarrollo.
 * En desarrollo: retorna el secreto si existe y tiene ≥32 chars, o null con warning (una sola vez).
 * En producción: siempre null (se usa NextAuth).
 */
function getDevSecret(): string | null {
  if (!esDesarrollo()) return null;

  const secret = process.env.DEV_SESSION_SECRET;
  if (!secret) {
    if (!devSecretWarned) {
      console.warn('[auth] DEV_SESSION_SECRET no configurado en .env. Dev login deshabilitado. Ver .env.example');
      devSecretWarned = true;
    }
    return null;
  }
  if (secret.length < 32) {
    if (!devSecretWarned) {
      console.warn('[auth] DEV_SESSION_SECRET demasiado corto (mínimo 32 caracteres). Dev login deshabilitado.');
      devSecretWarned = true;
    }
    return null;
  }
  return secret;
}

/**
 * Firma HMAC-SHA256 para la cookie (solo desarrollo).
 * Retorna null si no hay secreto válido.
 */
async function firmarCookie(userId: string): Promise<string | null> {
  const secret = getDevSecret();
  if (!secret) return null;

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
  if (!expected) return false;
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
 * Si falta DEV_SESSION_SECRET o es inválido, devuelve null con warning.
 */
export async function getSesionActual(): Promise<SesionUsuario | null> {
  if (!esDesarrollo()) return null;

  const secret = getDevSecret();
  if (!secret) return null; // Ya loggeó warning en getDevSecret()

  const cookieStore = await cookies();
  const userId = cookieStore.get(SESION_COOKIE_NAME)?.value;
  const signature = cookieStore.get(SESION_SIGNATURE_COOKIE_NAME)?.value;

  if (!userId || !signature) return null;
  if (!(await verificarFirma(userId, signature))) return null;

  try {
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
  } catch (error) {
    // DB no disponible: retornar null para no bloquear el bootup.
    // La siguiente petición reintenta la conexión.
    if (esErrorDBNoDisponible(error)) {
      console.warn('[auth] Database no disponible. Retrying on next request.');
      return null;
    }
    throw error;
  }
}

/**
 * Crea la cookie de sesión httpOnly para el usuario dado.
 * Solo funciona en desarrollo. Fuera de desarrollo no hace nada.
 * Retorna false si falta DEV_SESSION_SECRET o es inválido.
 */
export async function crearSesionDev(userId: string): Promise<boolean> {
  if (!esDesarrollo()) return false;

  const secret = getDevSecret();
  if (!secret) return false; // Ya loggeó warning

  const cookieStore = await cookies();
  const signature = await firmarCookie(userId);
  if (!signature) return false;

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

/**
 * Lee y verifica la cookie de sesión dev desde la petición entrante, SIN
 * consultar la BD. Usada por proxy.ts para redirigir peticiones sin sesión.
 * Retorna el userId si la firma es válida; null en cualquier otro caso.
 */
export async function getUserIdSesionDev(request: Request): Promise<string | null> {
  if (!esDesarrollo()) return null;
  if (!getDevSecret()) return null;

  const cookieHeader = request.headers.get('cookie') ?? '';
  const valores = new Map<string, string>();
  for (const parte of cookieHeader.split(';')) {
    const [clave, ...resto] = parte.trim().split('=');
    if (clave && resto.length > 0) {
      valores.set(decodeURIComponent(clave), decodeURIComponent(resto.join('=')));
    }
  }

  const userId = valores.get(SESION_COOKIE_NAME);
  const signature = valores.get(SESION_SIGNATURE_COOKIE_NAME);
  if (!userId || !signature) return null;

  return (await verificarFirma(userId, signature)) ? userId : null;
}