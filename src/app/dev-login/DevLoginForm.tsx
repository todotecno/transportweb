'use client';

import { useState, FormEvent } from 'react';

interface DevUsuario {
  id: string;
  email: string;
  nombre: string;
  rol: 'NORMAL' | 'APROBADOR' | 'ADMIN';
}

interface DevLoginFormProps {
  usuarios: Array<DevUsuario | null>;
}

const rolConfig: Record<'NORMAL' | 'APROBADOR' | 'ADMIN', { label: string; color: string }> = {
  NORMAL: { label: 'Usuario Normal', color: 'bg-green-600 hover:bg-green-700' },
  APROBADOR: { label: 'Aprobador', color: 'bg-blue-600 hover:bg-blue-700' },
  ADMIN: { label: 'Administrador', color: 'bg-purple-600 hover:bg-purple-700' },
};

export default function DevLoginForm({ usuarios }: DevLoginFormProps) {
  const [error, setError] = useState<string | null>(null);
  const [loadingUserId, setLoadingUserId] = useState<string | null>(null);

  const handleLogin = async (e: FormEvent<HTMLFormElement>, userId: string) => {
    e.preventDefault();
    setError(null);
    setLoadingUserId(userId);

    try {
      const res = await fetch('/api/dev-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.redirect) {
          window.location.href = data.redirect;
        }
      } else {
        const err = await res.json();
        setError(err.message || 'Error al iniciar sesión');
      }
    } catch {
      setError('Error de red al iniciar sesión');
    } finally {
      setLoadingUserId(null);
    }
  };

  return (
    <>
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {usuarios.map(usuario => {
          if (!usuario) return null;

          const config = rolConfig[usuario.rol];

          return (
            <form
              key={usuario.id}
              onSubmit={e => handleLogin(e, usuario.id)}
              className="w-full"
            >
              <button
                type="submit"
                disabled={loadingUserId === usuario.id}
                className={`w-full ${config.color} text-white font-medium py-3 px-4 rounded-lg transition-colors flex items-center justify-between disabled:opacity-50`}
              >
                <div className="text-left">
                  <p className="font-semibold">{usuario.nombre}</p>
                  <p className="text-xs opacity-90">{usuario.email}</p>
                </div>
                <span className="bg-white/20 px-2 py-0.5 rounded text-xs font-bold">
                  {loadingUserId === usuario.id ? 'Ingresando...' : config.label.toUpperCase()}
                </span>
              </button>
            </form>
          );
        })}
      </div>
    </>
  );
}
