import { prisma } from '@/lib/prisma';
import { esDesarrollo } from '@/lib/auth';
import { Rol } from '@prisma/client';
import DevLoginForm from './DevLoginForm';
import DbErrorBanner from './DbErrorBanner';
export const dynamic = 'force-dynamic';

async function getUsuariosPorRol() {
  // findMany por rol: se listan TODOS los usuarios de cada rol
  // (no solo el primero), para poder elegir cualquier cuenta de prueba
  const [normal, aprobador, admin, administracion] = await Promise.all([
    prisma.usuario.findMany({
      where: { rol: Rol.NORMAL },
      select: { id: true, email: true, nombre: true, rol: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.usuario.findMany({
      where: { rol: Rol.APROBADOR },
      select: { id: true, email: true, nombre: true, rol: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.usuario.findMany({
      where: { rol: Rol.ADMIN },
      select: { id: true, email: true, nombre: true, rol: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.usuario.findMany({
      where: { rol: Rol.ADMINISTRACION },
      select: { id: true, email: true, nombre: true, rol: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  return { normal, aprobador, admin, administracion };
}

export default async function DevLoginPage() {
  if (!esDesarrollo()) {
    return (
      <main className="flex min-h-screen items-center justify-center p-8">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Acceso denegado</h1>
          <p className="text-gray-600">Esta página solo está disponible en entorno de desarrollo.</p>
        </div>
      </main>
    );
  }

  let data;
  try {
    data = await getUsuariosPorRol();
  } catch {
    // DB no disponible: mostrar página con error
    return (
      <main className="flex min-h-screen items-center justify-center p-8 bg-gray-50">
        <div className="w-full max-w-md bg-white rounded-xl shadow-lg p-8">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900">TransportWeb</h1>
            <p className="mt-2 text-gray-600">Database no disponible</p>
          </div>
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-medium">Error de conexión</p>
            <p className="mt-1">
              No se pudo conectar a la base de datos. Verifica que Postgres está corriendo
              (<code className="bg-red-100 px-1">docker compose up -d</code>) y recarga la página.
            </p>
          </div>
        </div>
      </main>
    );
  }

  const { normal, aprobador, admin, administracion } = data;

  return (
    <main className="flex min-h-screen items-center justify-center p-8 bg-gray-50">
      <div className="w-full max-w-md bg-white rounded-xl shadow-lg p-8">
        <DbErrorBanner />

        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">TransportWeb</h1>
          <p className="mt-2 text-gray-600">Login de desarrollo - Selecciona un usuario</p>
          <p className="mt-1 text-sm text-amber-600 font-medium">Solo disponible en desarrollo (NODE_ENV=development)</p>
        </div>

        <DevLoginForm usuariosPorRol={{ admin, aprobador, normal, administracion }} />

        <div className="mt-6 p-4 bg-gray-50 rounded-lg text-sm text-gray-600">
          <p className="font-medium mb-2">Usuarios de prueba (seed):</p>
          <ul className="space-y-1 text-left">
            <li><code className="bg-gray-200 px-1">admin@example.com</code> — ADMIN</li>
            <li><code className="bg-gray-200 px-1">administracion@example.com</code> — ADMINISTRACION</li>
            <li><code className="bg-gray-200 px-1">aprobador@example.com</code> — APROBADOR (titular)</li>
            <li><code className="bg-gray-200 px-1">aprobador2@example.com</code> — APROBADOR (delegado)</li>
            <li><code className="bg-gray-200 px-1">user1@example.com</code> / <code className="bg-gray-200 px-1">user2@example.com</code> — NORMAL (grupo)</li>
            <li><code className="bg-gray-200 px-1">user3@example.com</code> — NORMAL (sin grupo)</li>
          </ul>
          <p className="mt-3 text-xs text-gray-500">
            <strong>Nota:</strong> No hay validación de contraseña en este login de desarrollo.
            La cookie se firma con un secreto de desarrollo. En producción se usará NextAuth/SSO.
          </p>
        </div>
      </div>
    </main>
  );
}