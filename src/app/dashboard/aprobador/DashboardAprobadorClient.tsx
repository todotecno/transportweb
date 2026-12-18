'use client';

import { useState, useEffect, FormEvent, ChangeEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Rol } from '@prisma/client';
import AddressAutocomplete from '../usuario/AddressAutocomplete';
import DateTimeInput from '../usuario/DateTimeInput';
import UsuariosAdminClient, {
  UsuarioAdmin,
  GrupoAdmin,
} from '../admin/usuarios/UsuariosAdminClient';
import TransportistasAdminClient, {
  TransportistaAdmin,
} from '../admin/transportistas/TransportistasAdminClient';
import GruposAprobadoresClient from '../admin/grupos/GruposAprobadoresClient';

const MapPicker = dynamic(() => import('../usuario/MapPicker'), { ssr: false });

export interface TicketRevisar {
  id: number;
  numero: number;
  origen: string;
  origenLat: number | null;
  origenLng: number | null;
  destino: string;
  destinoLat: number | null;
  destinoLng: number | null;
  fechaHora: string | Date;
  motivo: string;
  observaciones: string | null;
  estado: 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';
  motivoRechazo: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  creador: { nombre: string; email: string; grupoId: string | null };
  transportista: { nombre: string; mail: string };
  aprobador: { nombre: string; email: string } | null;
}

type RolAprobacion = Exclude<Rol, 'NORMAL' | 'ADMINISTRACION'>;

export interface UsuarioConFacultad {
  id: string;
  nombre: string;
  email: string;
  rol: RolAprobacion;
}

export interface GrupoConDelegado {
  id: string;
  nombre: string;
  delegado: UsuarioConFacultad | null;
}

export interface TicketPropio {
  id: number;
  numero: number;
  origen: string;
  origenLat: number | null;
  origenLng: number | null;
  destino: string;
  destinoLat: number | null;
  destinoLng: number | null;
  fechaHora: string | Date;
  motivo: string;
  observaciones: string | null;
  estado: 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';
  motivoRechazo: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  transportista: { nombre: string };
}

interface Transportista {
  id: string;
  nombre: string;
}

interface DashboardAprobadorClientProps {
  initialPendientes: TicketRevisar[];
  initialTransportistas: Transportista[];
  initialTicketsPropios: TicketPropio[];
  usuarioNombre: string;
  usuarioRol: Rol;
  /** Solo el dashboard admin: título del panel (por defecto "Panel de Aprobación"). */
  tituloPanel?: string;
  /** Solo el dashboard admin: resumen de tickets ACEPTADOS del mes actual. */
  totalAceptadosMes?: number;
  /** Solo el dashboard admin: etiqueta del mes actual (p. ej. "diciembre 2026"). */
  etiquetaMes?: string;
  /** Solo el dashboard admin: URL de la vista "Ver todos los tickets" (pestaña nueva). */
  verTodosTicketsUrl?: string;
  /** Solo el dashboard admin: usuarios para la pestaña "Usuarios" (tabla + edición). */
  initialUsuarios?: UsuarioAdmin[];
  /** Solo el dashboard admin: grupos para asignar en la pestaña "Usuarios". */
  grupos?: GrupoAdmin[];
  /** Solo el dashboard admin: transportistas para la pestaña "Transportistas" (alta + edición). */
  initialTransportistasGestion?: TransportistaAdmin[];
  /** Grupos donde el usuario es aprobador titular, con su delegado actual (para la pestaña Delegación). */
  misGruposConDelegado?: GrupoConDelegado[];
  /** Usuarios con facultad de aprobación (APROBADOR/ADMIN) para elegir delegado. */
  usuariosConFacultad?: UsuarioConFacultad[];
  /** Solo el dashboard admin: usuarios con facultad de aprobación para la gestión de grupos. */
  usuariosConFacultadGrupos?: UsuarioConFacultad[];
  /** Solo el dashboard admin: ID del usuario actual (para excluir de selectores de delegación). */
  usuarioActualId?: string;
}

type EstadoTicket = 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';

export const estadoConfig: Record<EstadoTicket, { label: string; className: string }> = {
  PENDIENTE: { label: 'Pendiente', className: 'bg-amber-100 text-amber-800' },
  ACEPTADO: { label: 'Aceptado', className: 'bg-green-100 text-green-800' },
  DENEGADO: { label: 'Denegado', className: 'bg-red-100 text-red-800' },
};

interface FormData {
  transportistaId: string;
  origen: string;
  origenLat: number | null;
  origenLng: number | null;
  destino: string;
  destinoLat: number | null;
  destinoLng: number | null;
  fechaHora: string;
  motivo: string;
  observaciones: string;
}

export const formatFecha = (fecha: string | Date) => {
  return new Date(fecha).toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const claseBadgeEstado = (estado: TicketRevisar['estado']) => {
  switch (estado) {
    case 'ACEPTADO':
      return 'bg-green-100 text-green-800';
    case 'DENEGADO':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-amber-100 text-amber-800';
  }
};

export const formatTrayecto = (origen: string, destino: string) => `${origen} → ${destino}`;
export const formatoNumero = (numero: number) => numero.toString().padStart(6, '0');

function Fila({ etiqueta, valor }: { etiqueta: string; valor: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 border-b border-gray-100 py-2 last:border-0">
      <dt className="text-sm font-medium text-gray-500">{etiqueta}</dt>
      <dd className="col-span-2 break-words text-sm text-gray-900">{valor}</dd>
    </div>
  );
}

export default function DashboardAprobadorClient({
  initialPendientes,
  initialTransportistas,
  initialTicketsPropios,
  usuarioNombre,
  usuarioRol,
  tituloPanel,
  totalAceptadosMes,
  etiquetaMes,
  verTodosTicketsUrl,
  initialUsuarios,
  grupos,
  initialTransportistasGestion,
  misGruposConDelegado = [],
  usuariosConFacultad = [],
  usuariosConFacultadGrupos = [],
  usuarioActualId,
}: DashboardAprobadorClientProps) {
  // Use usuarioActualId from props (passed from page), or empty string if not provided
  const currentUserId = usuarioActualId ?? '';
  const [activeTab, setActiveTab] = useState<
    'revision' | 'mi-transporte' | 'usuarios' | 'transportistas' | 'delegacion' | 'grupos'
  >('revision');
  const [ticketsPendientes, setTicketsPendientes] = useState(initialPendientes);
  const [detalleTicket, setDetalleTicket] = useState<TicketRevisar | null>(null);
  const [rechazoTicket, setRechazoTicket] = useState<TicketRevisar | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState('');
  const [motivoError, setMotivoError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [exito, setExito] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [ticketsPropios, setTicketsPropios] = useState(initialTicketsPropios);
  const [formData, setFormData] = useState<FormData>({
    transportistaId: '',
    origen: '',
    origenLat: null,
    origenLng: null,
    destino: '',
    destinoLat: null,
    destinoLng: null,
    fechaHora: '',
    motivo: '',
    observaciones: '',
  });
  const [errors, setErrors] = useState<Partial<FormData>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<'origen' | 'destino' | null>(null);

  // Delegación
  const [delegacionModalAbierto, setDelegacionModalAbierto] = useState<GrupoConDelegado | null>(null);
  const [delegadoSeleccionado, setDelegadoSeleccionado] = useState<string>('');
  const [guardandoDelegacion, setGuardandoDelegacion] = useState(false);
  const [errorDelegacion, setErrorDelegacion] = useState<string | null>(null);

  const pathname = usePathname();

  useEffect(() => {
    if (exito) {
      const t = setTimeout(() => setExito(null), 5000);
      return () => clearTimeout(t);
    }
  }, [exito]);

  useEffect(() => {
    if (formError) {
      const t = setTimeout(() => setFormError(null), 5000);
      return () => clearTimeout(t);
    }
  }, [formError]);

  const resolverTicket = async (
    ticket: TicketRevisar,
    payload: { estado: 'ACEPTADO' | 'DENEGADO'; motivoRechazo?: string }
  ) => {
    setExito(null);
    setEnviando(true);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 409) setTicketsPendientes((p) => p.filter((t) => t.id !== ticket.id));
        throw new Error(
          data?.message ||
            `Error al resolver el ticket #${formatoNumero(ticket.numero)} (HTTP ${res.status})`
        );
      }
      setTicketsPendientes((p) => p.filter((t) => t.id !== ticket.id));
      return { ok: true, mailOk: data?.mailOk };
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Error al resolver el ticket');
      return { ok: false };
    } finally {
      setEnviando(false);
    }
  };

  const aceptar = async (ticket: TicketRevisar) => {
    const r = await resolverTicket(ticket, { estado: 'ACEPTADO' });
    if (r.ok) {
      let m = `Ticket #${formatoNumero(ticket.numero)} aceptado. La resolución quedó registrada.`;
      if (r.mailOk === false) m += ' (Advertencia: no se pudo enviar la notificación por mail)';
      setExito(m);
    }
  };
  const abrirRechazo = (ticket: TicketRevisar) => {
    setRechazoTicket(ticket);
    setMotivoRechazo('');
    setMotivoError(null);
  };
  const cerrarRechazo = () => {
    setRechazoTicket(null);
    setMotivoRechazo('');
    setMotivoError(null);
  };
  const confirmarRechazo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rechazoTicket) return;
    if (!motivoRechazo.trim()) {
      setMotivoError('El motivo del rechazo es obligatorio');
      return;
    }
    const t = rechazoTicket;
    const r = await resolverTicket(t, { estado: 'DENEGADO', motivoRechazo: motivoRechazo.trim() });
    if (r.ok) {
      cerrarRechazo();
      let m = `Ticket #${formatoNumero(t.numero)} rechazado. El motivo quedó registrado en el ticket.`;
      if (r.mailOk === false) m += ' (Advertencia: no se pudo enviar la notificación por mail)';
      setExito(m);
    }
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((p) => ({ ...p, [name]: value }));
    if (errors[name as keyof typeof errors]) setErrors((p) => ({ ...p, [name]: undefined }));
  };
  const handleAddressSelect = (
    field: 'origen' | 'destino',
    address: string,
    lat: number,
    lng: number
  ) => {
    setFormData((p) => ({ ...p, [field]: address, [`${field}Lat`]: lat, [`${field}Lng`]: lng }));
    setErrors((p) => ({ ...p, [field]: undefined }));
  };
  const handleAddressManualChange = (field: 'origen' | 'destino', value: string) => {
    setFormData((p) => ({ ...p, [field]: value, [`${field}Lat`]: null, [`${field}Lng`]: null }));
    setErrors((p) => ({ ...p, [field]: undefined }));
  };
  const validateForm = () => {
    const ne: Partial<FormData> = {};
    if (!formData.transportistaId) ne.transportistaId = 'Selecciona una empresa de transporte';
    if (!formData.origen.trim()) ne.origen = 'El origen es obligatorio';
    if (!formData.destino.trim()) ne.destino = 'El destino es obligatorio';
    if (!formData.fechaHora) ne.fechaHora = 'La fecha y hora son obligatorias';
    if (!formData.motivo.trim()) ne.motivo = 'El motivo es obligatorio';
    setErrors(ne);
    return Object.keys(ne).length === 0;
  };
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
        credentials: 'include',
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Error al crear el ticket');
      }
      const nt = await res.json();
      setTicketsPropios((p) => [nt, ...p]);
      setIsModalOpen(false);
      setFormData({
        transportistaId: '',
        origen: '',
        origenLat: null,
        origenLng: null,
        destino: '',
        destinoLat: null,
        destinoLng: null,
        fechaHora: '',
        motivo: '',
        observaciones: '',
      });
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Error al crear el ticket');
    } finally {
      setIsSubmitting(false);
    }
  };
  const openMapPicker = (mode: 'origen' | 'destino') => setMapMode(mode);
  const handleMapSelect = (coords: { lat: number; lng: number; address: string }) => {
    if (mapMode) handleAddressSelect(mapMode, coords.address, coords.lat, coords.lng);
    setMapMode(null);
  };

  // --- Delegación ---
  const abrirDelegacion = (grupo: GrupoConDelegado) => {
    setDelegacionModalAbierto(grupo);
    setDelegadoSeleccionado(grupo.delegado?.id ?? '');
    setErrorDelegacion(null);
  };

  const cerrarDelegacion = () => {
    setDelegacionModalAbierto(null);
    setDelegadoSeleccionado('');
    setErrorDelegacion(null);
  };

  const guardarDelegacion = async () => {
    if (!delegacionModalAbierto) return;
    setGuardandoDelegacion(true);
    setErrorDelegacion(null);
    try {
      const res = await fetch(`/api/grupos/${delegacionModalAbierto.id}/delegado`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delegadoId: delegadoSeleccionado || null }),
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 503) {
          setErrorDelegacion('Sesión no válida o base de datos no disponible. Verifica tu conexión y reintenta.');
          setGuardandoDelegacion(false);
          return;
        }
        throw new Error(data?.message || `No se pudo actualizar la delegación (HTTP ${res.status})`);
      }
      const actualizado = await res.json();
      // Actualizar la lista local
      setExito(
        actualizado.delegado
          ? `Delegación asignada a ${actualizado.delegado.nombre} en el grupo "${actualizado.grupo.nombre}".`
          : `Delegación quitada del grupo "${actualizado.grupo.nombre}".`
      );
      // Cerrar modal de delegación para reflejar cambios
      cerrarDelegacion();
    } catch (e) {
      setErrorDelegacion(e instanceof Error ? e.message : 'Error al guardar la delegación');
    } finally {
      setGuardandoDelegacion(false);
    }
  };
  // --- Fin Delegación ---

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="mb-6">
        <div className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-2 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="text-base font-semibold text-gray-900">
              {tituloPanel ?? 'Panel de Aprobación'}
            </span>
            {usuarioRol === 'ADMIN' && pathname !== '/dashboard/admin' && (
              <>
                <Link
                  href="/dashboard/admin"
                  className="rounded-lg bg-purple-100 px-3 py-1 text-xs font-medium text-purple-700 hover:bg-purple-200"
                >
                  Panel de Administración
                </Link>
                <Link
                  href="/dashboard/admin/grupos"
                  className="rounded-lg bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-200"
                >
                  Grupos
                </Link>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-600">
              {usuarioNombre} <span className="text-gray-400">({usuarioRol})</span>
            </span>
            <Link href="/dev-login" className="text-sm text-gray-500 hover:text-gray-700">
              Cambiar usuario
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {exito && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {exito}
          </div>
        )}
        {totalAceptadosMes !== undefined && (
          <section className="mb-6 rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-medium uppercase tracking-wide text-gray-500">
                  Resumen del mes{etiquetaMes ? ` — ${etiquetaMes}` : ''}
                </h2>
                <p className="mt-2 flex items-center gap-2">
                  <span className="text-3xl font-bold text-gray-900">{totalAceptadosMes}</span>
                  <span className="text-sm text-gray-600">
                    tickets{' '}
                    <span className="inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">
                      ACEPTADO
                    </span>{' '}
                    del mes
                  </span>
                </p>
              </div>
              {verTodosTicketsUrl && (
                <Link
                  href={verTodosTicketsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 self-start rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 sm:self-center"
                >
                  Ver todos los tickets
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                    />
                  </svg>
                </Link>
              )}
            </div>
          </section>
        )}
        <div className="mb-6 border-b border-gray-200">
          <nav className="flex gap-8" aria-label="Pestañas del dashboard">
            <button
              onClick={() => setActiveTab('revision')}
              className={`flex items-center gap-2 border-b-2 px-1 py-4 text-sm font-medium transition-colors ${activeTab === 'revision' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'}`}
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              Revisión
              {ticketsPendientes.length > 0 && (
                <span className="inline-flex items-center justify-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
                  {ticketsPendientes.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('mi-transporte')}
              className={`flex items-center gap-2 border-b-2 px-1 py-4 text-sm font-medium transition-colors ${activeTab === 'mi-transporte' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'}`}
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                />
              </svg>
              Mi transporte
              {ticketsPropios.length > 0 && (
                <span className="inline-flex items-center justify-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-800">
                  {ticketsPropios.length}
                </span>
              )}
            </button>
            {usuarioRol === 'ADMIN' && (
              <>
                <button
                  onClick={() => setActiveTab('usuarios')}
                  className={`flex items-center gap-2 border-b-2 px-1 py-4 text-sm font-medium transition-colors ${activeTab === 'usuarios' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'}`}
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 11a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                    />
                  </svg>
                  Usuarios
                </button>
                <button
                  onClick={() => setActiveTab('transportistas')}
                  className={`flex items-center gap-2 border-b-2 px-1 py-4 text-sm font-medium transition-colors ${activeTab === 'transportistas' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'}`}
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                    />
                  </svg>
                  Transportistas
                </button>
              </>
            )}
            {/* Pestaña Delegación: solo para APROBADOR (el ADMIN usa la gestión completa en /dashboard/admin) */}
            {usuarioRol === 'APROBADOR' && misGruposConDelegado.length > 0 && (
              <button
                onClick={() => setActiveTab('delegacion')}
                className={`flex items-center gap-2 border-b-2 px-1 py-4 text-sm font-medium transition-colors ${activeTab === 'delegacion' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'}`}
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                  />
                </svg>
                Delegación
              </button>
            )}
            {/* Pestaña Grupos: solo para ADMIN */}
            {usuarioRol === 'ADMIN' && grupos && grupos.length > 0 && (
              <button
                onClick={() => setActiveTab('grupos')}
                className={`flex items-center gap-2 border-b-2 px-1 py-4 text-sm font-medium transition-colors ${activeTab === 'grupos' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'}`}
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 6h16M4 10h16M4 14h16M4 18h16"
                  />
                </svg>
                Grupos
              </button>
            )}
          </nav>
        </div>

        {activeTab === 'revision' && (
          <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
            {ticketsPendientes.length === 0 ? (
              <div className="p-12 text-center">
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
                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <h3 className="mt-2 text-sm font-medium text-gray-900">
                  No hay tickets pendientes de revisión
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  Los tickets pendientes de los usuarios de tus grupos aparecerán acá.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        N° Ticket
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        Usuario
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        Trayecto
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        Fecha / Hora
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        Empresa
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 bg-white">
                    {ticketsPendientes.map((t) => (
                      <tr key={t.id} className="hover:bg-gray-50">
                        <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                          #{formatoNumero(t.numero)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                          {t.creador.nombre}
                        </td>
                        <td className="max-w-xs truncate px-6 py-4 text-sm text-gray-600">
                          {formatTrayecto(t.origen, t.destino)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                          {formatFecha(t.fechaHora)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                          {t.transportista.nombre}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => setDetalleTicket(t)}
                              className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200"
                            >
                              Ver detalle
                            </button>
                            <button
                              disabled={enviando}
                              onClick={() => aceptar(t)}
                              className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                            >
                              Aceptar
                            </button>
                            <button
                              disabled={enviando}
                              onClick={() => abrirRechazo(t)}
                              className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                            >
                              Rechazar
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
        )}

        {activeTab === 'mi-transporte' && (
          <div>
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">Mis Tickets</h2>
              <button
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 4v16m8-8H4"
                  />
                </svg>
                Requerir Transporte
              </button>
            </div>
            <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
              {ticketsPropios.length === 0 ? (
                <div className="p-12 text-center">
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
                      d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                    />
                  </svg>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No tienes tickets</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Haz clic en "Requerir Transporte" para crear tu primer ticket.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                          N° Ticket
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                          Trayecto
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                          Fecha / Hora
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                          Empresa
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                          Estado
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 bg-white">
                      {ticketsPropios.map((t) => (
                        <tr key={t.id} className="hover:bg-gray-50">
                          <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                            #{t.numero.toString().padStart(6, '0')}
                          </td>
                          <td className="max-w-xs truncate px-6 py-4 text-sm text-gray-600">
                            {formatTrayecto(t.origen, t.destino)}
                          </td>
                          <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                            {formatFecha(t.fechaHora)}
                          </td>
                          <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                            {t.transportista.nombre}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${estadoConfig[t.estado].className}`}
                            >
                              {estadoConfig[t.estado].label}
                            </span>
                            {t.estado === 'DENEGADO' && t.motivoRechazo && (
                              <p className="mt-1 max-w-xs text-xs text-red-600">
                                Motivo: {t.motivoRechazo}
                              </p>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {isModalOpen && (
              <div
                className="fixed inset-0 z-50 overflow-y-auto"
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-title"
              >
                <div className="flex min-h-full items-center justify-center p-4">
                  <div
                    className="fixed inset-0 bg-black/50"
                    onClick={() => setIsModalOpen(false)}
                  />
                  <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">
                    <div className="flex items-center justify-between border-b p-4">
                      <h3 id="modal-title" className="text-lg font-semibold text-gray-900">
                        Requerir Transporte
                      </h3>
                      <button
                        onClick={() => setIsModalOpen(false)}
                        className="text-gray-400 hover:text-gray-500"
                      >
                        <svg
                          className="h-6 w-6"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M6 18L18 6M6 6l12 12"
                          />
                        </svg>
                      </button>
                    </div>
                    <form onSubmit={handleSubmit} className="space-y-4 p-4">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Empresa de Transporte <span className="text-red-500">*</span>
                        </label>
                        <select
                          id="transportistaId"
                          name="transportistaId"
                          value={formData.transportistaId}
                          onChange={handleChange}
                          className={`w-full rounded-lg border bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.transportistaId ? 'border-red-500' : 'border-gray-300'}`}
                        >
                          <option value="">Selecciona una empresa</option>
                          {initialTransportistas.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.nombre}
                            </option>
                          ))}
                        </select>
                        {errors.transportistaId && (
                          <p className="mt-1 text-sm text-red-600">{errors.transportistaId}</p>
                        )}
                      </div>
                      <AddressAutocomplete
                        label="Origen"
                        required
                        value={formData.origen}
                        onChange={(v) =>
                          handleChange({
                            target: { name: 'origen', value: v },
                          } as ChangeEvent<HTMLInputElement>)
                        }
                        onManualChange={(v) => handleAddressManualChange('origen', v)}
                        onSelect={(a, la, lo) => handleAddressSelect('origen', a, la, lo)}
                        placeholder="Escribe una dirección o usa el mapa"
                        error={errors.origen}
                      />
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => openMapPicker('origen')}
                          className="whitespace-nowrap rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
                        >
                          🗺️ Seleccionar en mapa
                        </button>
                        {formData.origenLat && formData.origenLng && (
                          <p className="mt-1 text-xs text-gray-500">
                            Coordenadas: {Number(formData.origenLat).toFixed(6)},{' '}
                            {Number(formData.origenLng).toFixed(6)}
                          </p>
                        )}
                      </div>
                      <AddressAutocomplete
                        label="Destino"
                        required
                        value={formData.destino}
                        onChange={(v) =>
                          handleChange({
                            target: { name: 'destino', value: v },
                          } as ChangeEvent<HTMLInputElement>)
                        }
                        onManualChange={(v) => handleAddressManualChange('destino', v)}
                        onSelect={(a, la, lo) => handleAddressSelect('destino', a, la, lo)}
                        placeholder="Escribe una dirección o usa el mapa"
                        error={errors.destino}
                      />
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => openMapPicker('destino')}
                          className="whitespace-nowrap rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
                        >
                          🗺️ Seleccionar en mapa
                        </button>
                        {formData.destinoLat && formData.destinoLng && (
                          <p className="mt-1 text-xs text-gray-500">
                            Coordenadas: {Number(formData.destinoLat).toFixed(6)},{' '}
                            {Number(formData.destinoLng).toFixed(6)}
                          </p>
                        )}
                      </div>
                      <DateTimeInput
                        label="Fecha y Hora"
                        required
                        value={formData.fechaHora}
                        onChange={(v) => {
                          setFormData((p) => ({ ...p, fechaHora: v }));
                          if (errors.fechaHora) setErrors((p) => ({ ...p, fechaHora: undefined }));
                        }}
                        error={errors.fechaHora}
                      />
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Motivo <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          id="motivo"
                          name="motivo"
                          value={formData.motivo}
                          onChange={handleChange}
                          rows={3}
                          placeholder="Describe el motivo del traslado"
                          className={`w-full rounded-lg border bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.motivo ? 'border-red-500' : 'border-gray-300'}`}
                        />
                        {errors.motivo && (
                          <p className="mt-1 text-sm text-red-600">{errors.motivo}</p>
                        )}
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Observaciones (opcional)
                        </label>
                        <textarea
                          id="observaciones"
                          name="observaciones"
                          value={formData.observaciones}
                          onChange={handleChange}
                          rows={2}
                          placeholder="Información adicional..."
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      {formError && (
                        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-700">{formError}</p>
                      )}

                      <div className="flex justify-end gap-3 border-t pt-4">
                        <button
                          type="button"
                          onClick={() => setIsModalOpen(false)}
                          className="rounded-lg bg-gray-100 px-4 py-2 font-medium text-gray-700 hover:bg-gray-200"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:bg-blue-400"
                        >
                          {isSubmitting ? 'Creando...' : 'Crear Ticket'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            )}
            {mapMode && (
              <MapPicker
                onSelect={handleMapSelect}
                onClose={() => setMapMode(null)}
                title={mapMode === 'origen' ? 'Seleccionar Origen' : 'Seleccionar Destino'}
              />
            )}
          </div>
        )}

        {activeTab === 'usuarios' && usuarioRol === 'ADMIN' && initialUsuarios && grupos && (
          <div>
            <h2 className="mb-6 text-2xl font-bold text-gray-900">Usuarios</h2>
            <UsuariosAdminClient usuarios={initialUsuarios} grupos={grupos} />
          </div>
        )}

        {activeTab === 'transportistas' &&
          usuarioRol === 'ADMIN' &&
          initialTransportistasGestion && (
            <div>
              <h2 className="mb-6 text-2xl font-bold text-gray-900">Transportistas</h2>
              <TransportistasAdminClient transportistas={initialTransportistasGestion} />
            </div>
          )}

        {activeTab === 'delegacion' && usuarioRol === 'APROBADOR' && (
          <div>
            <h2 className="mb-6 text-2xl font-bold text-gray-900">Delegar mis grupos</h2>
            <p className="mb-6 text-sm text-gray-600">
              Seleccioná un delegado para cada grupo donde sos aprobador titular. Mientras haya un delegado activo,
              los tickets de ese grupo aparecerán también en el dashboard del delegado, y el mail de notificación
              de "ticket creado" se enviará a ambos.
            </p>
            <div className="space-y-4">
              {misGruposConDelegado.map((grupo) => (
                <div key={grupo.id} className="rounded-xl border bg-white p-5 shadow-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">{grupo.nombre}</h3>
                      <p className="mt-1 text-sm text-gray-600">
                        {grupo.delegado ? (
                          <>
                            Delegado actual: <strong>{grupo.delegado.nombre}</strong> ({grupo.delegado.email})
                          </>
                        ) : (
                          <span className="text-gray-400">Sin delegado asignado</span>
                        )}
                      </p>
                    </div>
                    <button
                      onClick={() => abrirDelegacion(grupo)}
                      className="whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                    >
                      {grupo.delegado ? 'Cambiar delegado' : 'Asignar delegado'}
                    </button>
                  </div>
                </div>
              ))}
              {misGruposConDelegado.length === 0 && (
                <div className="rounded-xl border bg-white p-12 text-center">
                  <svg
                    className="mx-auto h-12 w-12 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      className="stroke-linecap round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                    />
                  </svg>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No tenés grupos asignados</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Cuando un admin te asigne como aprobador titular de un grupo, aparecerá acá para poder delegarlo.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'grupos' && usuarioRol === 'ADMIN' && grupos && usuariosConFacultadGrupos && (
          <div>
            <h2 className="mb-6 text-2xl font-bold text-gray-900">Gestión de Aprobadores por Grupo</h2>
            <GruposAprobadoresClient
              grupos={grupos}
              usuariosConFacultad={usuariosConFacultadGrupos}
              usuarioActualId={usuarioActualId ?? ''}
            />
          </div>
        )}

        {detalleTicket && (
          <div
            className="fixed inset-0 z-50 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detalle-ticket-title"
          >
            <div className="flex min-h-full items-center justify-center p-4">
              <div className="fixed inset-0 bg-black/50" onClick={() => setDetalleTicket(null)} />
              <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">
                <div className="flex items-center justify-between border-b p-4">
                  <h3 id="detalle-ticket-title" className="text-lg font-semibold text-gray-900">
                    Ticket #{formatoNumero(detalleTicket.numero)}
                  </h3>
                  <button
                    onClick={() => setDetalleTicket(null)}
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
                <dl className="p-4">
                  <Fila
                    etiqueta="Estado"
                    valor={
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${claseBadgeEstado(detalleTicket.estado)}`}
                      >
                        {detalleTicket.estado}
                      </span>
                    }
                  />
                  <Fila
                    etiqueta="Usuario"
                    valor={`${detalleTicket.creador.nombre} (${detalleTicket.creador.email})`}
                  />
                  <Fila
                    etiqueta="Empresa"
                    valor={`${detalleTicket.transportista.nombre} (${detalleTicket.transportista.mail})`}
                  />
                  <Fila
                    etiqueta="Origen"
                    valor={
                      <>
                        {detalleTicket.origen}
                        {detalleTicket.origenLat !== null && detalleTicket.origenLng !== null && (
                          <span className="block text-xs text-gray-500">
                            {Number(detalleTicket.origenLat).toFixed(6)},{' '}
                            {Number(detalleTicket.origenLng).toFixed(6)}
                          </span>
                        )}
                      </>
                    }
                  />
                  <Fila
                    etiqueta="Destino"
                    valor={
                      <>
                        {detalleTicket.destino}
                        {detalleTicket.destinoLat !== null && detalleTicket.destinoLng !== null && (
                          <span className="block text-xs text-gray-500">
                            {Number(detalleTicket.destinoLat).toFixed(6)},{' '}
                            {Number(detalleTicket.destinoLng).toFixed(6)}
                          </span>
                        )}
                      </>
                    }
                  />
                  <Fila etiqueta="Fecha / Hora" valor={formatFecha(detalleTicket.fechaHora)} />
                  <Fila etiqueta="Motivo" valor={detalleTicket.motivo} />
                  <Fila
                    etiqueta="Observaciones"
                    valor={detalleTicket.observaciones ?? <span className="text-gray-400">—</span>}
                  />
                  <Fila
                    etiqueta="Motivo de rechazo"
                    valor={
                      detalleTicket.motivoRechazo ? (
                        <span className="text-red-700">{detalleTicket.motivoRechazo}</span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )
                    }
                  />
                  <Fila
                    etiqueta="Aprobador"
                    valor={
                      detalleTicket.aprobador
                        ? `${detalleTicket.aprobador.nombre} (${detalleTicket.aprobador.email})`
                        : 'Sin asignar'
                    }
                  />
                  <Fila etiqueta="Creado" valor={formatFecha(detalleTicket.createdAt)} />
                  <Fila
                    etiqueta="Última actualización"
                    valor={formatFecha(detalleTicket.updatedAt)}
                  />
                </dl>
                <div className="flex justify-end gap-3 border-t p-4">
                  <button
                    onClick={() => setDetalleTicket(null)}
                    className="rounded-lg bg-gray-100 px-4 py-2 font-medium text-gray-700 hover:bg-gray-200"
                  >
                    Cerrar
                  </button>
                  <button
                    disabled={enviando}
                    onClick={() => {
                      const t = detalleTicket;
                      setDetalleTicket(null);
                      aceptar(t);
                    }}
                    className="rounded-lg bg-green-600 px-4 py-2 font-medium text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    Aceptar
                  </button>
                  <button
                    disabled={enviando}
                    onClick={() => {
                      const t = detalleTicket;
                      setDetalleTicket(null);
                      abrirRechazo(t);
                    }}
                    className="rounded-lg bg-red-600 px-4 py-2 font-medium text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {rechazoTicket && (
          <div
            className="fixed inset-0 z-50 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rechazo-ticket-title"
          >
            <div className="flex min-h-full items-center justify-center p-4">
              <div className="fixed inset-0 bg-black/50" onClick={cerrarRechazo} />
              <div className="relative w-full max-w-md rounded-xl bg-white shadow-xl">
                <div className="flex items-center justify-between border-b p-4">
                  <h3 id="rechazo-ticket-title" className="text-lg font-semibold text-gray-900">
                    Rechazar ticket #{formatoNumero(rechazoTicket.numero)}
                  </h3>
                  <button onClick={cerrarRechazo} className="text-gray-400 hover:text-gray-500">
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
                <form onSubmit={confirmarRechazo} className="space-y-4 p-4">
                  <p className="text-sm text-gray-600">
                    El usuario {rechazoTicket.creador.nombre} no podrá usar este transporte. El
                    motivo quedará registrado en el ticket y visible en su historial.
                  </p>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Motivo del rechazo <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      id="motivoRechazo"
                      value={motivoRechazo}
                      onChange={(e) => {
                        setMotivoRechazo(e.target.value);
                        if (motivoError) setMotivoError(null);
                      }}
                      rows={3}
                      placeholder="Describe por qué se rechaza el ticket"
                      required
                      autoFocus
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500 ${motivoError ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    {motivoError && <p className="mt-1 text-sm text-red-600">{motivoError}</p>}
                  </div>
                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={cerrarRechazo}
                      className="rounded-lg bg-gray-100 px-4 py-2 font-medium text-gray-700 hover:bg-gray-200"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={enviando}
                      className="rounded-lg bg-red-600 px-4 py-2 font-medium text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {enviando ? 'Rechazando...' : 'Rechazar'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {delegacionModalAbierto && (
          <div
            className="fixed inset-0 z-50 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delegacion-modal-title"
          >
            <div className="flex min-h-full items-center justify-center p-4">
              <div className="fixed inset-0 bg-black/50" onClick={cerrarDelegacion} />
              <div className="relative w-full max-w-md rounded-xl bg-white shadow-xl">
                <div className="flex items-center justify-between border-b p-4">
                  <h3 id="delegacion-modal-title" className="text-lg font-semibold text-gray-900">
                    {delegacionModalAbierto.delegado ? 'Cambiar delegado' : 'Asignar delegado'}
                  </h3>
                  <button onClick={cerrarDelegacion} className="text-gray-400 hover:text-gray-500">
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
                  <p className="text-sm text-gray-600">
                    Grupo: <strong>{delegacionModalAbierto.nombre}</strong>
                  </p>
                  <p className="text-sm text-gray-600">
                    {delegacionModalAbierto.delegado
                      ? `Delegado actual: ${delegacionModalAbierto.delegado.nombre} (${delegacionModalAbierto.delegado.email})`
                      : 'Actualmente no hay delegado asignado.'}
                  </p>
                  <div>
                    <label
                      htmlFor="delegado-select"
                      className="mb-1 block text-sm font-medium text-gray-700"
                    >
                      Delegado (opcional)
                    </label>
                    <select
                      id="delegado-select"
                      value={delegadoSeleccionado}
                      onChange={(e) => setDelegadoSeleccionado(e.target.value)}
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                        errorDelegacion ? 'border-red-500' : 'border-gray-300'
                      }`}
                    >
                      <option value="">— Quitar delegado —</option>
                      {usuariosConFacultad
                        .filter(
                          (u) =>
                            u.id !== delegacionModalAbierto.delegado?.id &&
                            u.id !== currentUserId
                        )
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.nombre} ({u.email}) — {u.rol}
                          </option>
                        ))}
                    </select>
                    {errorDelegacion && <p className="mt-1 text-sm text-red-600">{errorDelegacion}</p>}
                  </div>
                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={cerrarDelegacion}
                      className="rounded-lg bg-gray-100 px-4 py-2 font-medium text-gray-700 hover:bg-gray-200"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={guardandoDelegacion}
                      onClick={guardarDelegacion}
                      className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {guardandoDelegacion ? 'Guardando...' : 'Guardar'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
