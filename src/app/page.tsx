import Link from 'next/link';

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <div className="max-w-2xl text-center">
        <h1 className="mb-4 text-4xl font-bold text-gray-900">TransportWeb</h1>
        <p className="mb-8 text-xl text-gray-600">
          Portal de gestión de transporte con roles de usuario, aprobador y administrador
        </p>
        <div className="space-y-4">
          <div className="rounded-lg border bg-white p-4 shadow">
            <h2 className="mb-2 text-lg font-semibold text-gray-900">Acceso</h2>
            <p className="text-left text-gray-600">
              En desarrollo, el ingreso es por el{' '}
              <Link
                href="/dev-login"
                className="font-medium text-blue-600 underline hover:text-blue-700"
              >
                login de desarrollo
              </Link>{' '}
              (elige cualquier cuenta de la base de datos). En producción se usará SSO
              (NextAuth).
            </p>
          </div>
          <div className="rounded-lg border bg-white p-4 shadow">
            <h2 className="mb-2 text-lg font-semibold text-gray-900">Pantallas</h2>
            <ul className="space-y-2 text-left text-gray-600">
              <li>
                <Link href="/dashboard/usuario" className="font-medium text-blue-600 underline">
                  /dashboard/usuario
                </Link>{' '}
                — requerir transporte y ver el historial de tickets (usuario)
              </li>
              <li>
                <Link
                  href="/dashboard/aprobador"
                  className="font-medium text-blue-600 underline"
                >{' '}
                  /dashboard/aprobador — aprobar o denegar tickets pendientes, y gestionar tus
                  propios tickets (aprobador o admin)
                </Link>
              </li>
              <li>
                <Link href="/dashboard/admin" className="font-medium text-blue-600 underline">
                  /dashboard/admin — resumen mensual y listado completo de tickets (admin)
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </main>
  );
}
