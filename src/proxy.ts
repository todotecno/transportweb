import { NextRequest, NextResponse } from 'next/server';
import { esDesarrollo, getUserIdSesionDev } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

/**
 * Proxy (renombre de middleware en esta versión de Next): protección de
 * rutas a nivel de red. Las páginas y API siguen validando la sesión y el
 * rol (defensa en profundidad); esto agrega la primera barrera:
 *
 * - Sin sesión: /dashboard/* → redirige a /dev-login; /api/* → 401.
 * - /dashboard/aprobador: un usuario NORMAL queda redirigido a su propio
 *   dashboard (solo APROBADOR y ADMIN entran).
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

  // 2) Barrera de rol: el dashboard de aprobación es solo APROBADOR/ADMIN
  if (pathname.startsWith('/dashboard/aprobador')) {
    try {
      const usuario = await prisma.usuario.findUnique({
        where: { id: userId },
        select: { rol: true },
      });
      if (usuario && usuario.rol === 'NORMAL') {
        return NextResponse.redirect(new URL('/dashboard/usuario', request.url));
      }
      // usuario null (DB caído o usuario borrado): deja que la página decida
    } catch {
      // DB no disponible: sin bloqueo, la página redirige a /dev-login?error=db
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/:path*'],
};
