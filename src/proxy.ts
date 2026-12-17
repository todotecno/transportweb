import { NextRequest, NextResponse } from 'next/server';
import { esDesarrollo, getUserIdSesionDev } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

/**
 * Proxy (renombre de middleware en esta versión de Next): protección de
 * rutas a nivel de red. Las páginas y API siguen validando la sesión y el
 * rol (defensa en profundidad); esto agrega la primera barrera:
 *
 * - Sin sesión: /dashboard/* → redirige a /dev-login; /api/* → 401.
 * - /dashboard/aprobador: un usuario NORMAL o ADMINISTRACION queda redirigido a su
 *   dashboard (solo APROBADOR y ADMIN entran).
 * - /dashboard/usuario: APROBADOR, ADMIN y ADMINISTRACION quedan redirigidos a
 *   su dashboard principal (APROBADOR → /dashboard/aprobador,
 *   ADMIN → /dashboard/admin, ADMINISTRACION → /dashboard/management;
 *   su función de tickets propios vive en la pestaña "Mi transporte").
 * - /dashboard/admin (y /dashboard/admin/*): exclusivo de ADMIN; APROBADOR
 *   va a /dashboard/aprobador, NORMAL a /dashboard/usuario,
 *   ADMINISTRACION a /dashboard/management.
 * - /dashboard/management (y /dashboard/management/*): exclusivo de
 *   ADMINISTRACION; ADMIN va a /dashboard/admin, APROBADOR a
 *   /dashboard/aprobador, NORMAL a /dashboard/usuario.
 *
 * Si la BD no está disponible, el proxy no bloquea nada (NextResponse.next()):
 * cada página gestiona su degradación (redirección a /dev-login?error=db).
 * En producción el proxy no hace nada (todavía no hay NextAuth/SSO).
 */
export async function proxy(request: NextRequest) {
  if (!esDesarrollo()) {
    return NextResponse.next();
  }

  const pathname = new URL(request.url).pathname;
  const esApi = pathname.startsWith('/api/');

  // La API de dev-login es pública (es la propia puerta de entrada)
  if (pathname === '/api/dev-login') {
    return NextResponse.next();
  }

  // 1) Barrera de autenticación: cookie de sesión firmada (sin BD)
  const userId = await getUserIdSesionDev(request).catch(() => null);

  if (!userId) {
    if (esApi) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/dev-login', request.url));
  }

  // 2) Barreras de rol sobre los dashboards (una sola consulta de BD)
  if (
    pathname.startsWith('/dashboard/aprobador') ||
    pathname.startsWith('/dashboard/usuario') ||
    pathname.startsWith('/dashboard/admin')
  ) {
    let usuario: { rol: string } | null = null;
    try {
      usuario = await prisma.usuario.findUnique({
        where: { id: userId },
        select: { rol: true },
      });
    } catch {
      // DB no disponible: sin bloqueo, la página redirige a /dev-login?error=db
      return NextResponse.next();
    }
    // usuario null (DB caído o usuario borrado): deja que la página decida

    // El dashboard de aprobación es solo APROBADOR/ADMIN
    if (
      (usuario?.rol === 'NORMAL' || usuario?.rol === 'ADMINISTRACION') &&
      pathname.startsWith('/dashboard/aprobador')
    ) {
      return NextResponse.redirect(
        new URL(
          usuario?.rol === 'ADMINISTRACION' ? '/dashboard/management' : '/dashboard/usuario',
          request.url,
        ),
      );
    }
    // El dashboard de administración es solo ADMIN
    if (pathname.startsWith('/dashboard/admin') && usuario?.rol !== 'ADMIN') {
      return NextResponse.redirect(
        new URL(
          usuario?.rol === 'APROBADOR'
            ? '/dashboard/aprobador'
            : usuario?.rol === 'ADMINISTRACION'
            ? '/dashboard/management'
            : '/dashboard/usuario',
          request.url,
        ),
      );
    }
    // El dashboard de management es solo ADMINISTRACION
    if (pathname.startsWith('/dashboard/management') && usuario?.rol !== 'ADMINISTRACION') {
      return NextResponse.redirect(
        new URL(
          usuario?.rol === 'ADMIN'
            ? '/dashboard/admin'
            : usuario?.rol === 'APROBADOR'
            ? '/dashboard/aprobador'
            : '/dashboard/usuario',
          request.url,
        ),
      );
    }
    // APROBADOR/ADMIN/ADMINISTRACION aterrizan en su dashboard principal:
    // APROBADOR en el de aprobación, ADMIN en el de administración,
    // ADMINISTRACION en el de management
    if (usuario && usuario.rol !== 'NORMAL' && pathname.startsWith('/dashboard/usuario')) {
      return NextResponse.redirect(
        new URL(
          usuario.rol === 'ADMIN'
            ? '/dashboard/admin'
            : usuario.rol === 'ADMINISTRACION'
            ? '/dashboard/management'
            : '/dashboard/aprobador',
          request.url,
        ),
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/:path*'],
};
