'use client';

import { FormEvent, useEffect, useState } from 'react';

type RolUsuario = 'NORMAL' | 'APROBADOR' | 'ADMIN' | 'ADMINISTRACION';

export interface UsuarioAdmin {
  id: string;
  nombre: string;
  email: string;
  rol: RolUsuario;
  grupoId: string | null;
}

export interface GrupoAdmin {
  id: string;
  nombre: string;
}

interface UsuariosAdminClientProps {
  usuarios: UsuarioAdmin[];
  grupos: GrupoAdmin[];
}

const ROLES: { value: RolUsuario; label: string }[] = [
  { value: 'NORMAL', label: 'Usuario' },
  { value: 'APROBADOR', label: 'Aprobador' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'ADMINISTRACION', label: 'Administración' },
];

function rolLabel(rol: RolUsuario): string {
  return ROLES.find((r) => r.value === rol)?.label ?? rol;
}

function rolClase(rol: RolUsuario): string {
  switch (rol) {
    case 'ADMIN':
      return 'bg-purple-100 text-purple-800';
    case 'APROBADOR':
      return 'bg-blue-100 text-blue-800';
    case 'ADMINISTRACION':
      return 'bg-indigo-100 text-indigo-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}

export default function UsuariosAdminClient({
  usuarios: usuariosIniciales,
  grupos,
}: UsuariosAdminClientProps) {
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>(usuariosIniciales);
  const [busqueda, setBusqueda] = useState('');
  const [gruposLocales, setGruposLocales] = useState<GrupoAdmin[]>(grupos);
  const [nombreGrupoNuevo, setNombreGrupoNuevo] = useState('');
  const [creandoGrupo, setCreandoGrupo] = useState(false);
  const [editando, setEditando] = useState<UsuarioAdmin | null>(null);
  const [rol, setRol] = useState<RolUsuario>('NORMAL');
  const [grupoId, setGrupoId] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (aviso) {
      const t = setTimeout(() => setAviso(null), 5000);
      return () => clearTimeout(t);
    }
  }, [aviso]);

  // Búsqueda por nombre de usuario (insensible a mayúsculas, en el cliente)
  const consulta = busqueda.trim().toLowerCase();
  const usuariosFiltrados = consulta
    ? usuarios.filter((u) => u.nombre.toLowerCase().includes(consulta))
    : usuarios;

  const nombreGrupo = (id: string | null) =>
    id ? (gruposLocales.find((g) => g.id === id)?.nombre ?? '—') : '—';

  const abrirModal = (u: UsuarioAdmin) => {
    setEditando(u);
    setRol(u.rol);
    setGrupoId(u.grupoId ?? '');
    setAviso(null);
  };

  const cerrarModal = () => {
    setEditando(null);
    setGuardando(false);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!editando) return;
    setGuardando(true);
    try {
      const res = await fetch(`/api/usuarios/${editando.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rol, grupoId: grupoId || null }),
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 503) {
          alert(
            'Sesión no válida o base de datos no disponible. Verifica tu conexión y reintenta.'
          );
          setGuardando(false);
          return;
        }
        throw new Error(data?.message || `No se pudo actualizar el usuario (HTTP ${res.status})`);
      }
      const actualizado: UsuarioAdmin = await res.json();
      setUsuarios((prev) =>
        prev.map((u) =>
          u.id === actualizado.id ? { ...u, rol: actualizado.rol, grupoId: actualizado.grupoId } : u
        )
      );
      setAviso(`Usuario ${actualizado.nombre} actualizado.`);
      setEditando(null);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Error al actualizar el usuario');
    } finally {
      setGuardando(false);
    }
  };

  const crearGrupo = async (e: FormEvent) => {
    e.preventDefault();
    const nombre = nombreGrupoNuevo.trim();
    if (!nombre) return;
    setCreandoGrupo(true);
    setAviso(null);
    try {
      const res = await fetch('/api/grupos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre }),
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 503) {
          alert(
            'Sesión no válida o base de datos no disponible. Verifica tu conexión y reintenta.'
          );
          setCreandoGrupo(false);
          return;
        }
        throw new Error(data?.message || `No se pudo crear el grupo (HTTP ${res.status})`);
      }
      const nuevo: GrupoAdmin = await res.json();
      setGruposLocales((prev) => [...prev, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre)));
      setNombreGrupoNuevo('');
      setAviso(`Grupo ${nuevo.nombre} creado.`);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Error al crear el grupo');
    } finally {
      setCreandoGrupo(false);
    }
  };

  return (
    <div>
      {aviso && (
        <div className="mb-4 rounded-lg bg-green-100 px-4 py-3 text-sm text-green-800">{aviso}</div>
      )}

      {/* Buscador por nombre + alta de grupo */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-xs">
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <svg
              className="h-4 w-4 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-4.35-4.35M17 10a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </span>
          <input
            type="search"
            placeholder="Buscar por nombre de usuario..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <form onSubmit={crearGrupo} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="nuevo-grupo" className="sr-only">
            Nombre del nuevo grupo
          </label>
          <input
            id="nuevo-grupo"
            placeholder="Nombre del nuevo grupo"
            value={nombreGrupoNuevo}
            onChange={(e) => setNombreGrupoNuevo(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 sm:w-64"
          />
          <button
            type="submit"
            disabled={creandoGrupo || !nombreGrupoNuevo.trim()}
            className="whitespace-nowrap rounded-lg bg-gray-800 px-4 py-2 text-sm font-medium text-white hover:bg-gray-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creandoGrupo ? 'Creando...' : 'Crear grupo'}
          </button>
        </form>
      </div>

      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        {usuarios.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-sm font-medium text-gray-900">No hay usuarios</h3>
            <p className="mt-1 text-sm text-gray-500">Aún no se crearon usuarios.</p>
          </div>
        ) : usuariosFiltrados.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-sm font-medium text-gray-900">Sin resultados</h3>
            <p className="mt-1 text-sm text-gray-500">
              No hay usuarios cuyo nombre contenga «{busqueda.trim()}».
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                    Nombre
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                    Mail
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                    Rol
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                    Grupo
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {usuariosFiltrados.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50">
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                      {u.nombre}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">{u.email}</td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${rolClase(u.rol)}`}
                      >
                        {rolLabel(u.rol)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                      {nombreGrupo(u.grupoId)}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => abrirModal(u)}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de edición: rol y grupo */}
      {editando && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-editar-usuario"
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/50" onClick={cerrarModal} />
            <div className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b p-4">
                <h3 id="modal-editar-usuario" className="text-lg font-semibold text-gray-900">
                  Editar usuario
                </h3>
                <button
                  type="button"
                  onClick={cerrarModal}
                  className="text-gray-400 hover:text-gray-500"
                >
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
              <form onSubmit={guardar} className="space-y-4 p-4">
                <p className="text-sm text-gray-600">
                  {editando.nombre} ({editando.email})
                </p>
                <div>
                  <label
                    htmlFor="editar-rol"
                    className="mb-1 block text-sm font-medium text-gray-700"
                  >
                    Rol
                  </label>
                  <select
                    id="editar-rol"
                    value={rol}
                    onChange={(e) => setRol(e.target.value as RolUsuario)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="editar-grupo"
                    className="mb-1 block text-sm font-medium text-gray-700"
                  >
                    Grupo
                  </label>
                  <select
                    id="editar-grupo"
                    value={grupoId}
                    onChange={(e) => setGrupoId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Sin grupo</option>
                    {gruposLocales.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2 border-t pt-4">
                  <button
                    type="button"
                    onClick={cerrarModal}
                    className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardando}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {guardando ? 'Guardando...' : 'Guardar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
