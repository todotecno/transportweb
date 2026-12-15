import { prisma } from '@/lib/prisma';
import { crearSesionDev, esDesarrollo } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { Rol } from '@prisma/client';

async function getUsuariosPorRol() {
  const [normal, aprobador, admin] = await Promise.all([
    prisma.usuario.findFirst({
      where: { rol: Rol.NORMAL },
      select: { id: true, email: true, nombre: true, rol: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.usuario.findFirst({
      where: { rol: Rol.APROBADOR },
      select: { id: true, email: true, nombre: true, rol: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.usuario.findFirst({
      where: { rol: Rol.ADMIN },
      select: { id: true, email: true, nombre: true, rol: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  return { normal, aprobador, admin };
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

  const { normal, aprobador, admin } = await getUsuariosPorRol();

  return (
    <main className="flex min-h-screen items-center justify-center p-8 bg-gray-50">
      <div className="w-full max-w-md bg-white rounded-xl shadow-lg p-8">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">TransportWeb</h1>
          <p className="mt-2 text-gray-600">Login de desarrollo - Selecciona un usuario</p>
          <p className="mt-1 text-sm text-amber-600 font-medium">Solo disponible en desarrollo</p>
        </div>

        <div className="space-y-3">
          {[
            { usuario: admin, label: 'Administrador', color: 'bg-purple-600 hover:bg-purple-700', badge: 'ADMIN' },
            { usuario: aprobador, label: 'Aprobador', color: 'bg-blue-600 hover:bg-blue-700', badge: 'APROBADOR' },
            { usuario: normal, label: 'Usuario Normal', color: 'bg-green-600 hover:bg-green-700', badge: 'NORMAL' },
          ].map(({ usuario, label, color, badge }) => (
            usuario ? (
              <form
                key={usuario.id}
                action={async (formData: FormData) => {
                  'use server';
                  const userId = formData.get('userId') as string;
                  await crearSesionDev(userId);
                  redirect('/dashboard/usuario');
                }}
                className="w-full"
              >
                <button
                  type="submit"
                  name="userId"
                  value={usuario.id}
                  className={`w-full ${color} text-white font-medium py-3 px-4 rounded-lg transition-colors flex items-center justify-between`}
                >
                  <div className="text-left">
                    <p className="font-semibold">{usuario.nombre}</p>
                    <p className="text-xs opacity-90">{usuario.email}</p>
                  </div>
                  <span className="bg-white/20 px-2 py-0.5 rounded text-xs font-bold">{badge}</span>
                </button>
              </form>
            ) : (
              <div key={`missing-${label}`} className="text-center text-gray-400 py-3 bg-gray-100 rounded-lg">
                No hay usuario {label.toLowerCase()} sembrado
              </div>
            )
          ))}
        </div>

        <div className="mt-6 p-4 bg-gray-50 rounded-lg text-sm text-gray-600">
          <p className="font-medium mb-2">Credenciales de prueba (password: <code className="bg-gray-200 px-1">password123</code>)</p>
          <ul className="space-y-1 text-left">
            <li><code className="bg-gray-200 px-1">admin@example.com</code> — ADMIN</li>
            <li><code className="bg-gray-200 px-1">aprobador@example.com</code> — APROBADOR</li>
            <li><code className="bg-gray-200 px-1">user1@example.com</code> — NORMAL</li>
            <li><code className="bg-gray-200 px-1">user2@example.com</code> — NORMAL</li>
          </ul>
        </div>
      </div>
    </main>
  );
}