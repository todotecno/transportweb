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
 * Get the current month range in the application timezone.
 * Returns inicioMes (start of month 00:00:00) and finMes (end of month 23:59:59.999).
 */
export function getRangoMesActulFechas(): { inicioMes: Date; finMes: Date } {
  const ahora = new Date();
  const year = ahora.getFullYear();
  const month = ahora.getMonth(); // 0-indexed

  // Start of month in APP_TIMEZONE
  const inicioMes = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));

  // End of month in APP_TIMEZONE (last day, 23:59:59.999)
  const finMes = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));

  return { inicioMes, finMes };
}

/**
 * Get the current month string label (e.g., "Diciembre de 2026").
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