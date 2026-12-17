import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';
import { SELECT_LISTADO } from '@/lib/ticketsFiltros';

/**
 * Exporta en Excel (.xlsx) TODOS los tickets, sin filtros ni paginación
 * (los filtros de la página `/dashboard/admin/tickets` no se aplican).
 * Requiere rol ADMIN.
 */

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

function formatFechaHoraExcel(d: Date): string {
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export async function GET() {
  try {
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }
    if (sesion.rol !== 'ADMIN') {
      return NextResponse.json(
        { message: 'Solo el rol ADMIN puede exportar tickets' },
        { status: 403 }
      );
    }

    const tickets = await prisma.ticket.findMany({
      select: SELECT_LISTADO,
      orderBy: { createdAt: 'desc' },
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'TransportWeb';
    workbook.created = new Date();

    // Mismas columnas que la tabla, más el motivo de rechazo.
    const hoja = workbook.addWorksheet('Tickets', {
      views: [{ showGridLines: false }],
    });

    hoja.columns = [
      { header: 'N° Ticket', key: 'numero', width: 12 },
      { header: 'Usuario', key: 'usuario', width: 32 },
      { header: 'Origen', key: 'origen', width: 35 },
      { header: 'Destino', key: 'destino', width: 35 },
      { header: 'Fecha / Hora', key: 'fechaHora', width: 18 },
      { header: 'Empresa', key: 'empresa', width: 28 },
      { header: 'Aprobador', key: 'aprobador', width: 28 },
      { header: 'Estado', key: 'estado', width: 12 },
      { header: 'Motivo de rechazo', key: 'motivoRechazo', width: 40 },
    ];

    // Encabezado resaltado + autofiltro
    const filaEncabezado = hoja.getRow(1);
    filaEncabezado.font = { bold: true };
    filaEncabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3CD' } };
    hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: hoja.columns.length } };

    for (const t of tickets) {
      hoja.addRow({
        numero: t.numero.toString().padStart(6, '0'),
        usuario: `${t.creador.nombre} (${t.creador.email})`,
        origen: t.origen,
        destino: t.destino,
        fechaHora: formatFechaHoraExcel(new Date(t.fechaHora)),
        empresa: t.transportista.nombre,
        aprobador: t.aprobador ? t.aprobador.nombre : '—',
        estado: t.estado,
        motivoRechazo: t.motivoRechazo ?? '',
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const ahora = new Date();
    const nombreArchivo = `tickets-${ahora.getFullYear()}-${pad2(ahora.getMonth() + 1)}-${pad2(ahora.getDate())}_${pad2(ahora.getHours())}-${pad2(ahora.getMinutes())}.xlsx`;

    return new NextResponse(buffer as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${nombreArchivo}"`,
        'Cache-Control': 'no-store',
        // Total exportado para que la UI lo muestre en el mensaje de éxito
        'X-Export-Total': String(tickets.length),
      },
    });
  } catch (error) {
    // DB no disponible: retornar 503 con info para que el cliente pueda redirigir
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al exportar tickets a Excel:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}
