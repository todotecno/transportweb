import { getSesionActual } from '@/lib/auth';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { dashboardPorRol } from '@/lib/rutas';
import { APP_TIMEZONE } from '@/lib/fechas';

type EstadoTicket = 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';

// Mismo estilo de badge de estado que los dashboards
const estadoConfig: Record<EstadoTicket, { label: string; className: string }> = {
  PENDIENTE: { label: 'Pendiente', className: 'bg-amber-100 text-amber-800' },
  ACEPTADO: { label: 'Aceptado', className: 'bg-green-100 text-green-800' },
  DENEGADO: { label: 'Denegado', className: 'bg-red-100 text-red-800' },
};

/** Format date in the application timezone */
const formatFecha = (fecha: string | Date) => {
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
};

function Fila({ etiqueta, valor }: { etiqueta: string; valor: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 border-b border-gray-100 py-2 last:border-0">
      <dt className="text-sm font-medium text-gray-500">{etiqueta}</dt>
      <dd className="col-span-2 break-words text-sm text-gray-900">{valor}</dd>
    </div>
  );
}

/** Ticket por número, con las relaciones que muestra la página */
async function getTicketPorNumero(numeroTicket: number) {
  return prisma.ticket.findUnique({
    where: { numero: numeroTicket },
    include: {
      creador: { select: { id: true, nombre: true, email: true, grupoId: true } },
      transportista: { select: { nombre: true, mail: true } },
      aprobador: { select: { nombre: true, email: true } },
    },
  });
}

export default async function TicketDetallePage({
  params,
}: {
  params: Promise<{ numero: string }>;
}) {
  const { numero } = await params;
  const numeroTicket = parseInt(numero, 10);
  // Un segmento que no es un número no puede corresponder a un ticket
  if (isNaN(numeroTicket)) {
    notFound();
  }

  let sesion: Awaited<ReturnType<typeof getSesionActual>>;

  try {
    sesion = await getSesionActual();
  } catch (error) {
    // DB no disponible: redirigir al login con aviso
    if (esErrorDBNoDisponible(error)) {
      redirect('/dev-login?error=db');
    }
    throw error;
  }

  if (!sesion) {
    redirect('/dev-login');
  }

  let ticket: Awaited<ReturnType<typeof getTicketPorNumero>>;
  try {
    ticket = await getTicketPorNumero(numeroTicket);
  } catch (error) {
    // DB no disponible: redirigir al login con aviso
    if (esErrorDBNoDisponible(error)) {
      redirect('/dev-login?error=db');
    }
    throw error;
  }

  // Ticket inexistente: 404
  if (!ticket) {
    notFound();
  }

  // Acceso: lo ve el creador, cualquier ADMIN, ADMINISTRACION y un APROBADOR cuyo grupo
  // incluya al creador (a él o a su delegado). Sin acceso → notFound()
  // (igual que el 404) para no revelar la existencia del ticket.
  if (sesion.rol !== 'ADMIN' && sesion.rol !== 'ADMINISTRACION') {
    const esCreador = ticket.creador.id === sesion.id;
    const esAprobador = ticket.aprobadorId === sesion.id;

    let accesoPorGrupo = false;
    if (sesion.rol === 'APROBADOR' && !esCreador && !esAprobador) {
      const grupoCreador = ticket.creador.grupoId;
      if (grupoCreador) {
        const acceso = await prisma.grupoAprobador.findFirst({
          where: {
            grupoId: grupoCreador,
            OR: [{ aprobadorId: sesion.id }, { delegadoId: sesion.id }],
          },
          select: { id: true },
        });
        accesoPorGrupo = acceso !== null;
      }
    }

    if (!esCreador && !esAprobador && !accesoPorGrupo) {
      notFound();
    }
  }

  const estado = estadoConfig[ticket.estado];
  // Botón de regreso: cada rol va a su dashboard correspondiente
  const dashboardUrl = dashboardPorRol(sesion.rol);

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Link
        href={dashboardUrl}
        className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline"
      >
        ← Volver a mi dashboard
      </Link>

      <div className="mt-4 rounded-lg bg-white shadow">
        <div className="flex items-center justify-between border-b border-gray-100 p-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Ticket #{ticket.numero.toString().padStart(6, '0')}
            </h1>
            <p className="text-sm text-gray-500">Creado el {formatFecha(ticket.createdAt)}</p>
          </div>
          <span
            className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold ${estado.className}`}
          >
            {estado.label}
          </span>
        </div>

        <div className="px-6 py-4">
          {ticket.estado === 'DENEGADO' && ticket.motivoRechazo && (
            <div className="mb-4 rounded-md bg-red-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-red-700">
                Motivo de rechazo
              </p>
              <p className="mt-1 text-sm text-red-700">{ticket.motivoRechazo}</p>
            </div>
          )}

          <dl>
            <Fila etiqueta="Empresa de transporte" valor={ticket.transportista.nombre} />
            <Fila etiqueta="Origen" valor={ticket.origen} />
            <Fila etiqueta="Destino" valor={ticket.destino} />
            <Fila etiqueta="Fecha / hora" valor={formatFecha(ticket.fechaHora)} />
            <Fila etiqueta="Motivo" valor={ticket.motivo} />
            <Fila
              etiqueta="Observaciones"
              valor={ticket.observaciones ?? <span className="text-gray-400">—</span>}
            />
            <Fila
              etiqueta="Creado por"
              valor={`${ticket.creador.nombre} (${ticket.creador.email})`}
            />
            <Fila
              etiqueta="Resuelto por"
              valor={
                ticket.aprobador ? (
                  `${ticket.aprobador.nombre} (${ticket.aprobador.email})`
                ) : (
                  <span className="text-gray-400">Pendiente de resolución</span>
                )
              }
            />
          </dl>
        </div>
      </div>
    </main>
  );
}
