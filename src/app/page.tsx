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
            <h2 className="mb-2 text-lg font-semibold text-gray-900">Estado del proyecto</h2>
            <ul className="space-y-2 text-left text-gray-600">
              <li>✅ Next.js 14 + TypeScript + App Router</li>
              <li>✅ Prisma ORM configurado</li>
              <li>✅ Docker Compose con PostgreSQL 16</li>
              <li>✅ ESLint + Prettier configurados</li>
              <li>⏳ Modelos Prisma (pendientes)</li>
              <li>⏳ Autenticación y dashboards (pendientes)</li>
            </ul>
          </div>
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
            <h3 className="mb-2 font-semibold text-blue-900">Próximos pasos</h3>
            <ol className="list-inside list-decimal space-y-1 text-left text-blue-700">
              <li>
                Levantar PostgreSQL:{' '}
                <code className="rounded bg-blue-100 px-1">docker compose up -d</code>
              </li>
              <li>
                Copiar <code className="rounded bg-blue-100 px-1">.env.example</code> a{' '}
                <code className="rounded bg-blue-100 px-1">.env</code>
              </li>
              <li>
                Instalar dependencias: <code className="rounded bg-blue-100 px-1">npm install</code>
              </li>
              <li>
                Generar cliente Prisma:{' '}
                <code className="rounded bg-blue-100 px-1">npm run db:generate</code>
              </li>
              <li>
                Crear modelos en{' '}
                <code className="rounded bg-blue-100 px-1">prisma/schema.prisma</code>
              </li>
              <li>
                Push a BD: <code className="rounded bg-blue-100 px-1">npm run db:push</code>
              </li>
              <li>
                Desarrollo: <code className="rounded bg-blue-100 px-1">npm run dev</code>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </main>
  );
}
