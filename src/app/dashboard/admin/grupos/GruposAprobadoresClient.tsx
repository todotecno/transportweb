'use client';

import { useState, FormEvent, useEffect } from 'react';
import { Rol } from '@prisma/client';

type RolAprobacion = Exclude<Rol, 'NORMAL' | 'ADMINISTRACION'>;

export interface UsuarioConFacultad {
  id: string;
  nombre: string;
  email: string;
  rol: RolAprobacion;
}

export interface GrupoAdmin {
  id: string;
  nombre: string;
}

export interface AprobadorGrupo {
  id: string;
  grupoId: string;
  aprobador: UsuarioConFacultad;
  delegado: UsuarioConFacultad | null;
}

export interface GruposAprobadoresClientProps {
  grupos: GrupoAdmin[];
  usuariosConFacultad: UsuarioConFacultad[];
  usuarioActualId: string;
}

function rolLabel(rol: UsuarioConFacultad['rol']): string {
  return rol === 'ADMIN' ? 'Admin' : 'Aprobador';
}

function rolClase(rol: UsuarioConFacultad['rol']): string {
  return rol === 'ADMIN' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800';
}

/** Helper to get current user info for the edit mode disabled select option */
function getUsuarioInfo(
  usuarios: UsuarioConFacultad[],
  id: string
): { nombre: string; email: string; rol: UsuarioConFacultad['rol'] } | null {
  const u = usuarios.find((user) => user.id === id);
  return u ? { nombre: u.nombre, email: u.email, rol: u.rol } : null;
}

export default function GruposAprobadoresClient({
  grupos: gruposIniciales,
  usuariosConFacultad: usuariosIniciales,
  usuarioActualId,
}: GruposAprobadoresClientProps) {
  const [grupoSeleccionado, setGrupoSeleccionado] = useState<string>('');
  const [aprobadoresDelGrupo, setAprobadoresDelGrupo] = useState<AprobadorGrupo[]>([]);
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [errorAviso, setErrorAviso] = useState<string | null>(null);
  const [errorModal, setErrorModal] = useState<string | null>(null);
  // Use props directly - they're already initialized server-side
  const grupos = gruposIniciales;
  const usuariosConFacultad = usuariosIniciales;

  // Modal para agregar/editar aprobador
  const [modalAbierto, setModalAbierto] = useState<'crear' | 'editar' | null>(null);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [aprobadorId, setAprobadorId] = useState('');
  const [delegadoId, setDelegadoId] = useState('');
  const [guardando, setGuardando] = useState(false);
  // Confirmación para eliminar
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);

  useEffect(() => {
    if (aviso) {
      const t = setTimeout(() => setAviso(null), 5000);
      return () => clearTimeout(t);
    }
  }, [aviso]);

  useEffect(() => {
    if (errorAviso) {
      const t = setTimeout(() => setErrorAviso(null), 5000);
      return () => clearTimeout(t);
    }
  }, [errorAviso]);

  // Cargar aprobadores del grupo seleccionado
  useEffect(() => {
    let cancelled = false;
    
    const fetchAprobadores = async () => {
      if (!grupoSeleccionado) return;
      
      setCargando(true);
      try {
        const res = await fetch(`/api/grupos/${grupoSeleccionado}/aprobadores`, { credentials: 'include' });
        if (!res.ok) throw new Error('Error al cargar aprobadores');
        const data = await res.json();
        if (!cancelled) {
          setAprobadoresDelGrupo(data.aprobadores || []);
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) {
          setAprobadoresDelGrupo([]);
        }
      } finally {
        if (!cancelled) {
          setCargando(false);
        }
      }
    };
    
    fetchAprobadores();
    
    return () => {
      cancelled = true;
    };
  }, [grupoSeleccionado]);

  const abrirModalEliminar = (idFila: string) => {
    setEliminandoId(idFila);
    setMostrarConfirmacion(true);
  };

  const confirmarEliminar = async () => {
    if (!eliminandoId || !grupoSeleccionado) return;
    setMostrarConfirmacion(false);
    setEliminandoId(null);
    try {
      const res = await fetch(`/api/grupos/${grupoSeleccionado}/aprobadores?idFila=${eliminandoId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message || 'Error al eliminar');
      }
      setAviso('Aprobador eliminado del grupo.');
      const refresh = await fetch(`/api/grupos/${grupoSeleccionado}/aprobadores`, { credentials: 'include' });
      const data = await refresh.json();
      setAprobadoresDelGrupo(data.aprobadores || []);
    } catch (e) {
      setErrorAviso(e instanceof Error ? e.message : 'Error al eliminar');
    }
  };

  const cancelarEliminar = () => {
    setMostrarConfirmacion(false);
    setEliminandoId(null);
  };

  const abrirModalCrear = () => {
    if (!grupoSeleccionado) return;
    setModalAbierto('crear');
    setEditandoId(null);
    setAprobadorId('');
    setDelegadoId('');
    setErrorModal(null);
  };

  const abrirModalEditar = (aprobador: AprobadorGrupo) => {
    setModalAbierto('editar');
    setEditandoId(aprobador.id);
    setAprobadorId(aprobador.aprobador.id);
    setDelegadoId(aprobador.delegado?.id ?? '');
    setErrorModal(null);
  };

  const cerrarModal = () => {
    setModalAbierto(null);
    setEditandoId(null);
    setGuardando(false);
  };

  const guardarAprobador = async (e: FormEvent) => {
    e.preventDefault();
    if (!grupoSeleccionado) return;
    setGuardando(true);
    setErrorModal(null);
    try {
      let res: Response;
      if (modalAbierto === 'crear') {
        res = await fetch(`/api/grupos/${grupoSeleccionado}/aprobadores`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ aprobadorId, delegadoId: delegadoId || null }),
          credentials: 'include',
        });
      } else {
        res = await fetch(`/api/grupos/${grupoSeleccionado}/aprobadores`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idFila: editandoId, nuevoAprobadorId: aprobadorId, delegadoId: delegadoId || null }),
          credentials: 'include',
        });
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 503) {
          setErrorModal('Sesión no válida o base de datos no disponible. Verifica tu conexión y reintenta.');
          setGuardando(false);
          return;
        }
        throw new Error(data?.message || `Error (HTTP ${res.status})`);
      }
      setAviso(modalAbierto === 'crear' ? 'Aprobador asignado correctamente.' : 'Aprobador actualizado correctamente.');
      cerrarModal();
      // Recargar lista
      const refresh = await fetch(`/api/grupos/${grupoSeleccionado}/aprobadores`, { credentials: 'include' });
      const data = await refresh.json();
      setAprobadoresDelGrupo(data.aprobadores || []);
    } catch (e) {
      setErrorModal(e instanceof Error ? e.message : 'Error al guardar');
    } finally {
      setGuardando(false);
    }
  };

  const eliminarAprobador = async (idFila: string) => {
    abrirModalEliminar(idFila);
  };

  // Filtrar usuarios disponibles para el selector (excluir los ya asignados como titulares
  // en este grupo, y excluir al usuario actual que no puede delegarse a sí mismo)
  const titularesIds = new Set(aprobadoresDelGrupo.map((a) => a.aprobador.id));
  const usuariosDisponibles = usuariosConFacultad.filter(
    (u) => !titularesIds.has(u.id) && u.id !== usuarioActualId
  );

  return (
    <div>
      {aviso && (
        <div className="mb-4 rounded-lg bg-green-100 px-4 py-3 text-sm text-green-800">{aviso}</div>
      )}
      {errorAviso && (
        <div className="mb-4 rounded-lg bg-red-100 px-4 py-3 text-sm text-red-800">{errorAviso}</div>
      )}

      {/* Selector de grupo */}
      <div className="mb-6">
        <label htmlFor="grupo-select" className="mb-1 block text-sm font-medium text-gray-700">
          Grupo
        </label>
        <select
          id="grupo-select"
          value={grupoSeleccionado}
          onChange={(e) => setGrupoSeleccionado(e.target.value)}
          className="w-full max-w-xs rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Seleccioná un grupo</option>
          {grupos.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nombre}
            </option>
          ))}
        </select>
      </div>

      {grupoSeleccionado && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Aprobadores del grupo</h3>
            {usuariosDisponibles.length > 0 && (
              <button
                onClick={abrirModalCrear}
                className="whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Agregar aprobador
              </button>
            )}
          </div>

          {cargando ? (
            <div className="flex items-center justify-center py-8">
              <svg className="animate-spin h-6 w-6 text-blue-600" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            </div>
          ) : aprobadoresDelGrupo.length === 0 ? (
            <div className="rounded-xl border bg-white p-8 text-center">
              <svg
                className="mx-auto h-12 w-12 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 11a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
              <h3 className="mt-2 text-sm font-medium text-gray-900">Sin aprobadores asignados</h3>
              <p className="mt-1 text-sm text-gray-500">
                Los tickets de este grupo caerán en la bandeja de un ADMIN.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      Aprobador titular
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      Rol
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      Delegado
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {aprobadoresDelGrupo.map((a) => (
                    <tr key={a.id} className="hover:bg-gray-50">
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-900">
                        {a.aprobador.nombre} <span className="text-gray-500">({a.aprobador.email})</span>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4">
                        <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${rolClase(a.aprobador.rol)}`}>
                          {rolLabel(a.aprobador.rol)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        {a.delegado ? (
                          <>
                            {a.delegado.nombre} <span className="text-gray-400">({a.delegado.email})</span>
                          </>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => abrirModalEditar(a)}
                            className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200"
                          >
                            Editar
                          </button>
                          <button
                            onClick={() => eliminarAprobador(a.id)}
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {usuariosDisponibles.length === 0 && aprobadoresDelGrupo.length > 0 && (
            <p className="text-sm text-gray-500">
              Todos los usuarios con facultad de aprobación ya son titulares de este grupo.
            </p>
          )}
        </div>
      )}

      {/* Modal Crear/Editar Aprobador */}
      {modalAbierto && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-aprobador-title"
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/50" onClick={cerrarModal} />
            <div className="relative w-full max-w-md rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b p-4">
                <h3 id="modal-aprobador-title" className="text-lg font-semibold text-gray-900">
                  {modalAbierto === 'crear' ? 'Agregar aprobador' : 'Editar aprobador'}
                </h3>
                <button onClick={cerrarModal} className="text-gray-400 hover:text-gray-500">
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <form onSubmit={guardarAprobador} className="space-y-4 p-4">
                <div>
                  <label htmlFor="aprobador-select" className="mb-1 block text-sm font-medium text-gray-700">
                    Aprobador titular <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="aprobador-select"
                    value={aprobadorId}
                    onChange={(e) => setAprobadorId(e.target.value)}
                    disabled={modalAbierto === 'editar'} // No permitir cambiar el titular al editar (requiere delete+create)
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                      modalAbierto === 'editar' ? 'bg-gray-50 cursor-not-allowed' : 'border-gray-300'
                    }`}
                  >
                    <option value="">Seleccioná un aprobador</option>
                    {/* En modo editar, mostrar el titular actual (deshabilitado) */}
                    {modalAbierto === 'editar' && aprobadorId && (
                      (() => {
                        const info = getUsuarioInfo(usuariosConFacultad, aprobadorId);
                        return (
                          <option value={aprobadorId} disabled>
                            {info?.nombre} ({info?.email}) — {info?.rol ? rolLabel(info.rol) : 'Titular'} (actual)
                          </option>
                        );
                      })()
                    )}
                    {usuariosDisponibles.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nombre} ({u.email}) — {rolLabel(u.rol)}
                      </option>
                    ))}
                  </select>
                  {modalAbierto === 'editar' && (
                    <p className="mt-1 text-xs text-gray-500">
                      Para cambiar el titular, eliminá la fila y creá una nueva.
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="delegado-select" className="mb-1 block text-sm font-medium text-gray-700">
                    Delegado (opcional)
                  </label>
                  <select
                    id="delegado-select"
                    value={delegadoId}
                    onChange={(e) => setDelegadoId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">— Quitar delegado —</option>
                    {usuariosConFacultad
                      .filter((u) => u.id !== aprobadorId && u.id !== usuarioActualId)
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nombre} ({u.email}) — {rolLabel(u.rol)}
                        </option>
                      ))}
                  </select>
                </div>
                {errorModal && <p className="text-sm text-red-600">{errorModal}</p>}
                <div className="flex justify-end gap-2 border-t pt-4">
                  <button type="button" onClick={cerrarModal} className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200">
                    Cancelar
                  </button>
                  <button type="submit" disabled={guardando || !aprobadorId} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
                    {guardando ? 'Guardando...' : modalAbierto === 'crear' ? 'Agregar' : 'Guardar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmación para eliminar */}
      {mostrarConfirmacion && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-confirmacion-title"
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/50" onClick={cancelarEliminar} />
            <div className="relative w-full max-w-md rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b p-4">
                <h3 id="modal-confirmacion-title" className="text-lg font-semibold text-gray-900">
                  Confirmation
                </h3>
                <button onClick={cancelarEliminar} className="text-gray-400 hover:text-gray-500">
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <div className="p-4">
                <p className="text-sm text-gray-700">¿Eliminar este aprobador del grupo?</p>
              </div>
              <div className="flex justify-end gap-2 border-t pt-4">
                <button onClick={cancelarEliminar} className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200">
                  Cancelar
                </button>
                <button onClick={confirmarEliminar} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700">
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}