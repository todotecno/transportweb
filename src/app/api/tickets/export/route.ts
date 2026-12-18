import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import type { Prisma } from '@prisma/client';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';
import { getRangoMes, formatFechaHoraExcel, APP_TIMEZONE } from '@/lib/fechas';
import { SELECT_LISTADO } from '@/lib/ticketsFiltros';

/**
 * Exporta en Excel (.xlsx) tickets, con alcance elegido por el admin:
 * - Sin parámetros: TODOS los tickets (todo el historial), sin filtros.
 * - `mes=YYYY-MM`: solo los tickets cuyo viaje (`fechaHora`) cae en ese mes
 *   (fecha del viaje, no la de creación del ticket).
 * Requiere rol ADMIN o ADMINISTRACION.
 */

const RE_MES = /^(\d{4})-(0[1-9]|1[0-2])$/;

export async function GET(request: NextRequest) {
  try {
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }
    if (sesion.rol !== 'ADMIN' && sesion.rol !== 'ADMINISTRACION') {
      return NextResponse.json(
        { message: 'Solo los roles ADMIN y ADMINISTRACION pueden exportar tickets' },
        { status: 403 }
      );
    }

    // mes=YYYY-MM (opcional): filtra por la fecha del viaje (fechaHora)
    const mesParam = request.nextUrl.searchParams.get('mes');
    let where: Prisma.TicketWhereInput | undefined;
    if (mesParam) {
      const m = mesParam.match(RE_MES);
      if (!m) {
        return NextResponse.json(
          { message: 'Parámetro mes inválido: use el formato YYYY-MM' },
          { status: 400 }
        );
      }
      const { inicioMes, finMes } = getRangoMes(Number(m[1]), Number(m[2]));
      where = { fechaHora: { gte: inicioMes, lte: finMes } };
    }

    const tickets = await prisma.ticket.findMany({
      ...(where ? { where } : {}),
      select: SELECT_LISTADO,
      orderBy: { createdAt: 'desc' },
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'TransportWeb';
    workbook.created = new Date();

    // Dos fechas: "Creado" (fecha de solicitud del ticket) y "Fecha / Hora"
    // (fecha del viaje) — mismas columnas que la tabla del admin.
    const hoja = workbook.addWorksheet('Tickets', {
      views: [{ showGridLines: false }],
    });

    hoja.columns = [
      { header: 'N° Ticket', key: 'numero', width: 12 },
      { header: 'Usuario', key: 'usuario', width: 32 },
      { header: 'Origen', key: 'origen', width: 35 },
      { header: 'Destino', key: 'destino', width: 35 },
      { header: 'Creado', key: 'creado', width: 18 },
      { header: 'Fecha / Hora', key: 'fechaHora', width: 18 },
      { header: 'Empresa', key: 'empresa', width: 28 },
      { header: 'Resuelto por', key: 'aprobador', width: 28 },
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
        creado: formatFechaHoraExcel(new Date(t.createdAt)),
        fechaHora: formatFechaHoraExcel(new Date(t.fechaHora)),
        empresa: t.transportista.nombre,
        aprobador: t.aprobador ? t.aprobador.nombre : '—',
        estado: t.estado,
        motivoRechazo: t.motivoRechazo ?? '',
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const ahora = new Date();
    // Usar APP_TIMEZONE para el nombre del archivo
    // hourCycle: 'h23' ensures 00-23 format (prevents AM/PM loss)
    const partes = new Intl.DateTimeFormat('en-US', {
      timeZone: APP_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(ahora)
      .reduce(
        (acc, p) => {
          acc[p.type] = p.value;
          return acc;
        },
        {} as Record<string, string>
      );
    const anio = partes.year;
    const mes = partes.month;
    const dia = partes.day;
    const hora = partes.hour;
    const minuto = partes.minute;
    const nombreArchivo = mesParam
      ? `tickets-mes-${mesParam}.xlsx`
      : `tickets-${anio}-${mes}-${dia}_${hora}-${minuto}.xlsx`;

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