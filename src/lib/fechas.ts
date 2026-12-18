/**
 * Timezone handling for the application.
 * Uses America/Argentina/Buenos_Aires as the default server timezone.
 */

export const APP_TIMEZONE = process.env.APP_TIMEZONE ?? 'America/Argentina/Buenos_Aires';

/**
 * Format a date in the application timezone (server-side).
 */
export function formatearFechaServidor(
  date: Date | string,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const defaultOptions: Intl.DateTimeFormatOptions = {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  };
  return new Intl.DateTimeFormat('es-AR', {
    ...defaultOptions,
    ...options,
  }).format(d);
}

/**
 * Format a date in the application timezone for Excel exports.
 */
export function formatFechaHoraExcel(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

/**
 * Get the current month string label (e.g., "Diciembre de 2026").
 * Uses the application timezone.
 */
export function getEtiquetaMesActual(): string {
  const ahora = new Date();
  // Use toLocaleDateString with explicit timezone
  const mesStr = ahora.toLocaleDateString('es-AR', {
    timeZone: APP_TIMEZONE,
    month: 'long',
    year: 'numeric',
  });
  // Capitalize first letter
  return mesStr.charAt(0).toUpperCase() + mesStr.slice(1);
}

/**
 * Calcula el offset de milisegundos entre la fecha y el inicio del día
 * en la zona horaria de la app.
 * Este offset se usa para convertir fechas UTC a la zona horaria correcta.
 */
function offsetMs(d: Date): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: APP_TIMEZONE,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value])
  );
  return (
    Date.UTC(
      +parts.year,
      +parts.month - 1,
      +parts.day,
      +parts.hour,
      +parts.minute,
      +parts.second
    ) - Math.floor(d.getTime() / 1000) * 1000
  );
}

/**
 * Crea una fecha en la zona horaria de la app para el día dado.
 * Usa offset para convertir de UTC a la zona horaria correcta.
 */
function zonaAUtc(anio: number, mes: number, dia: number): Date {
  const guess = Date.UTC(anio, mes - 1, dia);
  return new Date(guess - offsetMs(new Date(guess)));
}

/**
 * Rango de un mes específico en la zona horaria de la app.
 * `mes` va de 1 a 12. Usa APP_TIMEZONE para consistencia.
 */
export function getRangoMes(anio: number, mes: number): { inicioMes: Date; finMes: Date } {
  const inicioMes = zonaAUtc(anio, mes, 1);
  const finMes = new Date(zonaAUtc(anio, mes + 1, 1).getTime() - 1);
  return { inicioMes, finMes };
}

/**
 * Rango del mes actual en la zona horaria de la app.
 * Usa APP_TIMEZONE para consistencia con exportaciones y mails.
 * Lo usa el resumen mensual del dashboard admin para contar tickets ACEPTADO.
 */
export function getRangoMesActual(): { inicioMes: Date; finMes: Date; etiquetaMes: string } {
  const ahora = new Date();
  // Obtener año y mes en la zona horaria de la app
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(ahora);
  const anio = parseInt(parts.find((p) => p.type === 'year')!.value, 10);
  const mes = parseInt(parts.find((p) => p.type === 'month')!.value, 10);

  const { inicioMes, finMes } = getRangoMes(anio, mes);
  return {
    inicioMes,
    finMes,
    etiquetaMes: getEtiquetaMesActual(),
  };
}

/**
 * Rango de un día específico en la zona horaria de la app.
 * Devuelve { inicio: Date, fin: Date } para el día completo.
 * Usa APP_TIMEZONE para consistencia.
 */
export function rangoDiaEnZona(iso: string): { inicio: Date; fin: Date } {
  const d = new Date(iso);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: APP_TIMEZONE,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value])
  );
  const year = parseInt(parts.year, 10);
  const month = parseInt(parts.month, 10);
  const day = parseInt(parts.day, 10);
  const inicio = new Date(Date.UTC(year, month - 1, day));
  const fin = new Date(Date.UTC(year, month - 1, day, 23, 59, 59));
  return { inicio, fin };
}