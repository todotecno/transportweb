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
 * Rango de un mes específico en la zona horaria de la app.
 * `mes` va de 1 a 12. Usa APP_TIMEZONE para consistencia.
 */
export function getRangoMes(anio: number, mes: number): { inicioMes: Date; finMes: Date } {
  // Start of month in APP_TIMEZONE (00:00:00)
  const inicioMes = new Date(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: APP_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(Date.UTC(anio, mes - 1, 1))) + 'T00:00:00'
  );

  // End of month in APP_TIMEZONE (last day, 23:59:59.999)
  const finMes = new Date(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: APP_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(Date.UTC(anio, mes, 0))) + 'T23:59:59.999'
  );

  return { inicioMes, finMes };
}

/**
 * Rango del mes actual en la zona horaria de la app.
 * Usa APP_TIMEZONE para consistencia con exportaciones y mails.
 * Lo usa el resumen mensual del dashboard admin para contar tickets ACEPTADO.
 */
export function getRangoMesActual(): { inicioMes: Date; finMes: Date; etiquetaMes: string } {
  const { inicioMes, finMes } = getRangoMes(
    new Date().getFullYear(),
    new Date().getMonth() + 1
  );
  return {
    inicioMes,
    finMes,
    etiquetaMes: getEtiquetaMesActual(),
  };
}