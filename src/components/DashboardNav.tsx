'use client';

import Link from 'next/link';

interface DashboardNavProps {
  usuarioNombre: string;
  usuarioRol: 'APROBADOR' | 'ADMIN';
}

/**
 * Navbar del dashboard de tickets propios ("Mis tickets").
 * El dashboard de aprobación (/dashboard/aprobador) ya no usa esta
 * navbar: tiene sus propias pestañas (Revisión | Mi transporte) y un
 * encabezado con la información del usuario.
 */
export default function DashboardNav({ usuarioNombre, usuarioRol }: DashboardNavProps) {
  return (
    <div className="mb-6">
      <nav className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-2 shadow-sm">
        {/* Enlaces de navegación */}
        <div className="flex items-center gap-1">
          <Link
            href="/dashboard/usuario"
            className="rounded-lg px-3 py-1.5 text-sm font-medium transition-colors bg-blue-50 text-blue-600 hover:bg-blue-100"
          >
            Mis tickets
          </Link>
          <Link
            href="/dashboard/aprobador"
            className="rounded-lg px-3 py-1.5 text-sm font-medium transition-colors text-gray-500 hover:bg-gray-100 hover:text-gray-700"
          >
            Aprobación
          </Link>
        </div>

        {/* Usuario actual */}
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-600">
            {usuarioNombre} <span className="text-gray-400">({usuarioRol})</span>
          </span>
          <Link href="/dev-login" className="text-sm text-gray-500 hover:text-gray-700">
            Cambiar usuario
          </Link>
        </div>
      </nav>
    </div>
  );
}
