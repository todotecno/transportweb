'use client';

import { FormEvent, useEffect, useState } from 'react';

export interface TransportistaAdmin {
  id: string;
  nombre: string;
  mail: string;
  contactoMail: string;
  contactoTel: string;
}

interface TransportistasAdminClientProps {
  transportistas: TransportistaAdmin[];
}

interface FormTransportista {
  nombre: string;
  mail: string;
  contactoMail: string;
  contactoTel: string;
}

const FORM_VACIO: FormTransportista = { nombre: '', mail: '', contactoMail: '', contactoTel: '' };

const CAMPOS: { key: keyof FormTransportista; label: string; type: string; placeholder: string }[] =
  [
    {
      key: 'nombre',
      label: 'Nombre de la empresa',
      type: 'text',
      placeholder: 'Ej.: TransExpress S.A.',
    },
    { key: 'mail', label: 'Mail', type: 'email', placeholder: 'Ej.: info@empresa.com' },
    {
      key: 'contactoMail',
      label: 'Mail de contacto',
      type: 'email',
      placeholder: 'Ej.: contacto@empresa.com',
    },
    {
      key: 'contactoTel',
      label: 'Teléfono de contacto',
      type: 'tel',
      placeholder: 'Ej.: 011 4444-5555',
    },
  ];

function claseInput(): string {
  return 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500';
}

function CampoTransportista({
  campo,
  value,
  onChange,
}: {
  campo: (typeof CAMPOS)[number];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label
        htmlFor={`alta-${campo.key}`}
        className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-500"
      >
        {campo.label}
      </label>
      <input
        id={`alta-${campo.key}`}
        type={campo.type}
        required
        placeholder={campo.placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={claseInput()}
      />
    </div>
  );
}

export default function TransportistasAdminClient({
  transportistas: transportistasIniciales,
}: TransportistasAdminClientProps) {
  const [transportistas, setTransportistas] =
    useState<TransportistaAdmin[]>(transportistasIniciales);
  const [form, setForm] = useState<FormTransportista>(FORM_VACIO);
  const [creando, setCreando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const [editando, setEditando] = useState<TransportistaAdmin | null>(null);
  const [formEdit, setFormEdit] = useState<FormTransportista>(FORM_VACIO);
  const [guardandoEdit, setGuardandoEdit] = useState(false);

  // Delete confirmation modal
  const [eliminando, setEliminando] = useState<TransportistaAdmin | null>(null);
  const [eliminandoError, setEliminandoError] = useState<string | null>(null);
  const [eliminandoCargando, setEliminandoCargando] = useState(false);

  useEffect(() => {
    if (aviso) {
      const t = setTimeout(() => setAviso(null), 5000);
      return () => clearTimeout(t);
    }
  }, [aviso]);

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    setCreando(true);
    setAviso(null);
    try {
      const res = await fetch('/api/transportistas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 503) {
          alert(
            'Sesión no válida o base de datos no disponible. Verifica tu conexión y reintenta.'
          );
          setCreando(false);
          return;
        }
        throw new Error(data?.message || `No se pudo crear el transportista (HTTP ${res.status})`);
      }
      const nuevo: TransportistaAdmin = await res.json();
      setTransportistas((prev) =>
        [...prev, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre))
      );
      setForm(FORM_VACIO);
      setAviso(`Transportista ${nuevo.nombre} creada.`);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Error al crear el transportista');
    } finally {
      setCreando(false);
    }
  };

  const abrirModal = (t: TransportistaAdmin) => {
    setEditando(t);
    setFormEdit({
      nombre: t.nombre,
      mail: t.mail,
      contactoMail: t.contactoMail,
      contactoTel: t.contactoTel,
    });
    setAviso(null);
  };

  const cerrarModal = () => {
    setEditando(null);
    setGuardandoEdit(false);
  };

  const guardarEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editando) return;
    setGuardandoEdit(true);
    try {
      const res = await fetch(`/api/transportistas/${editando.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formEdit),
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 503) {
          alert(
            'Sesión no válida o base de datos no disponible. Verifica tu conexión y reintenta.'
          );
          setGuardandoEdit(false);
          return;
        }
        throw new Error(
          data?.message || `No se pudo actualizar el transportista (HTTP ${res.status})`
        );
      }
      const actualizado: TransportistaAdmin = await res.json();
      setTransportistas((prev) =>
        prev
          .map((t) => (t.id === actualizado.id ? { ...t, ...actualizado } : t))
          .sort((a, b) => a.nombre.localeCompare(b.nombre))
      );
      setAviso(`Transportista ${actualizado.nombre} actualizada.`);
      setEditando(null);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Error al actualizar el transportista');
    } finally {
      setGuardandoEdit(false);
    }
  };

  const eliminarTransportista = async () => {
    if (!eliminando) return;
    setEliminandoCargando(true);
    setEliminandoError(null);
    try {
      await eliminarTransportistaApi(eliminando.id);
      setTransportistas((prev) => prev.filter((t) => t.id !== eliminando.id));
      setAviso(`Transportista ${eliminando.nombre} eliminado.`);
      setEliminando(null);
    } catch (error) {
      setEliminandoError(error instanceof Error ? error.message : 'Error al eliminar el transportista');
    } finally {
      setEliminandoCargando(false);
    }
  };

  return (
    <div>
      {aviso && (
        <div className="mb-4 rounded-lg bg-green-100 px-4 py-3 text-sm text-green-800">{aviso}</div>
      )}

      {/* Alta de transportista */}
      <form
        onSubmit={crear}
        className="mb-6 grid grid-cols-1 gap-3 rounded-xl border bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="sm:col-span-2">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
            Alta de transportista
          </p>
        </div>
        {CAMPOS.map((campo) => (
          <div key={campo.key} className="sm:col-span-1">
            <CampoTransportista
              campo={campo}
              value={form[campo.key]}
              onChange={(v) => setForm((p) => ({ ...p, [campo.key]: v }))}
            />
          </div>
        ))}
        <div className="flex items-end sm:col-span-2 lg:col-span-5">
          <button
            type="submit"
            disabled={creando}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creando ? 'Creando...' : 'Agregar transportista'}
          </button>
        </div>
      </form>

      {/* Tabla de transportistas existentes */}
      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        {transportistas.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-sm font-medium text-gray-900">No hay transportistas</h3>
            <p className="mt-1 text-sm text-gray-500">
              Usá el formulario de arriba para agregar el primero.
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
                    Contacto
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                    Teléfono
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {transportistas.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-50">
                    <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                      {t.nombre}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">{t.mail}</td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                      {t.contactoMail}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                      {t.contactoTel}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => abrirModal(t)}
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEliminando(t)}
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
      </div>

      {/* Modal de edición */}
      {editando && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-editar-transportista"
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/50" onClick={cerrarModal} />
            <div className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b p-4">
                <h3 id="modal-editar-transportista" className="text-lg font-semibold text-gray-900">
                  Editar transportista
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
              <form onSubmit={guardarEdit} className="space-y-4 p-4">
                <p className="text-sm text-gray-600">{editando.nombre}</p>
                <div className="space-y-3">
                  {CAMPOS.map((campo) => (
                    <div key={campo.key}>
                      <label
                        htmlFor={`edit-${campo.key}`}
                        className="mb-1 block text-sm font-medium text-gray-700"
                      >
                        {campo.label}
                      </label>
                      <input
                        id={`edit-${campo.key}`}
                        type={campo.type}
                        required
                        value={formEdit[campo.key]}
                        onChange={(e) =>
                          setFormEdit((p) => ({ ...p, [campo.key]: e.target.value }))
                        }
                        className={claseInput()}
                      />
                    </div>
                  ))}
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
                    disabled={guardandoEdit}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {guardandoEdit ? 'Guardando...' : 'Guardar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmación de eliminación */}
      {eliminando && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-eliminar-transportista"
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/50" onClick={() => setEliminando(null)} />
            <div className="relative w-full max-w-md rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b p-4">
                <h3 id="modal-eliminar-transportista" className="text-lg font-semibold text-gray-900">
                  Eliminar transportista
                </h3>
                <button
                  type="button"
                  onClick={() => setEliminando(null)}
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
              <div className="p-4 space-y-4">
                <div className="flex items-center gap-3 rounded-lg bg-amber-50 border border-amber-200 p-4">
                  <svg
                    className="h-6 w-6 text-amber-500 flex-shrink-0"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <div>
                    <p className="text-sm font-medium text-amber-800">
                      ¿Estás seguro de que quieres eliminar este transportista?
                    </p>
                    <p className="mt-1 text-sm text-amber-700">
                      <strong>{eliminando.nombre}</strong> ({eliminando.mail})
                    </p>
                    <p className="mt-2 text-sm text-amber-700">
                      Esta acción no se puede deshacer. Se eliminarán todos los datos del transportista permanentemente.
                    </p>
                  </div>
                </div>

                {eliminandoError && (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                    {eliminandoError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEliminando(null)}
                    disabled={eliminandoCargando}
                    className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={eliminarTransportista}
                    disabled={eliminandoCargando}
                    className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {eliminandoCargando ? 'Eliminando...' : 'Sí, eliminar'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

async function eliminarTransportistaApi(id: string) {
  const res = await fetch(`/api/transportistas/${id}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.message || `Error al eliminar (HTTP ${res.status})`);
  }
  return res.json();
}
