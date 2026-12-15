'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

/**
 * Banner que muestra un aviso cuando la DB no estaba disponible y el usuario
 * fue redirigido desde un dashboard con ?error=db.
 */
function DbErrorBannerInner() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');

  if (error !== 'db') return null;

  return (
    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <p className="font-medium">Database no disponible</p>
      <p className="mt-1">
        No se pudo conectar a la base de datos. Asegúrate de que Postgres está corriendo
        (docker compose up -d) y recarga la página.
      </p>
    </div>
  );
}

export default function DbErrorBanner() {
  return (
    <Suspense fallback={null}>
      <DbErrorBannerInner />
    </Suspense>
  );
}
