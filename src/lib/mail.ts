/**
 * Mails automáticos de tickets — Nodemailer/SMTP.
 *
 * Configurar en .env (ver .env.example):
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM
 * y opcionalmente:
 *   APP_URL  — dominio base para los links del ticket (default: http://localhost:3000)
 *
 * Si las variables SMTP no están configuradas, los envíos se omiten y se
 * loguean (devolución false) para no romper los endpoints en desarrollo.
 */

import { createTransport, type Transporter } from 'nodemailer';
import { APP_TIMEZONE } from '@/lib/fechas';

/** Datos del ticket necesarios para armar los mails de notificación. */
export interface TicketMailData {
  id: number;
  numero: number;
  estado: 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';
  origen: string;
  destino: string;
  fechaHora: Date;
  motivo: string;
  observaciones?: string | null;
  motivoRechazo?: string | null;
  empresa: { nombre: string; mail: string };
  usuario: { nombre: string; email: string };
  aprobador?: { nombre: string; email: string } | null;
  /** Otros interesados (titulares y delegados del grupo, excluyendo al resolutor y al creador) */
  interesados?: { nombre: string; email: string }[];
}

/** Extended mail data for ticket creation - includes flag for interesados (holders/delegates who just receive notification) */
export interface TicketMailCreadoData extends TicketMailData {
  /** Indica si el destinatario es un interesado (titular/delegado que solo recibe notificación, no resuelve) */
  esInteresado?: boolean;
}

const LABEL_ESTADO: Record<TicketMailData['estado'], string> = {
  PENDIENTE: 'Pendiente de aprobación',
  ACEPTADO: 'Aceptado',
  DENEGADO: 'Denegado',
};

/* ------------------------------------------------------------------ */
/* Transporte SMTP (lazy, singleton)                                    */
/* ------------------------------------------------------------------ */

let transporter: Transporter | null = null;
let sinSmtpAvisado = false;

function obtenerTransporter(): Transporter | null {
  if (transporter) return transporter;

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS || !EMAIL_FROM) {
    if (!sinSmtpAvisado) {
      console.warn(
        '[mail] Variables SMTP no configuradas (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM). ' +
          'Los mails de ticket se omiten. Ver .env.example.'
      );
      sinSmtpAvisado = true;
    }
    return null;
  }

  const port = Number(SMTP_PORT);
  transporter = createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465, // TLS implícito en el puerto estándar de SMTPS
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  return transporter;
}

/**
 * Envía un mail. Devuelve true si se envió; false si se omitió por falta
 * de configuración SMTP o si falló el envío (se loguea el error).
 */
async function enviarMail(to: string[], subject: string, html: string): Promise<boolean> {
  const t = obtenerTransporter();
  if (!t) {
    console.log(`[mail] SMTP no configurado — se omitió: "${subject}" → ${to.join(', ')}`);
    return false;
  }

  try {
    await t.sendMail({ from: process.env.EMAIL_FROM, to, subject, html });
    return true;
  } catch (error) {
    console.error(`[mail] Error al enviar "${subject}" → ${to.join(', ')}:`, error);
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Plantillas                                                           */
/* ------------------------------------------------------------------ */

function esc(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function linkTicket(numero: number): string {
  const base = (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
  return `${base}/tickets/${numero}`;
}

function fechaTexto(fecha: Date): string {
  return fecha.toLocaleString('es-AR', {
    timeZone: APP_TIMEZONE,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Partes comunes a los tres mails: número, estado y link de revisión. */
function htmlEncabezado(t: TicketMailData): string {
  return `
    <p>Se recibió una notificación sobre el <strong>ticket de transporte #${t.numero}</strong>.</p>
    <table cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
      <tr>
        <td style="padding: 4px 12px 4px 0; color: #6b7280;">Nº de ticket:</td>
        <td style="padding: 4px 0;"><strong>#${t.numero}</strong></td>
      </tr>
      <tr>
        <td style="padding: 4px 12px 4px 0; color: #6b7280;">Estado:</td>
        <td style="padding: 4px 0;"><strong>${LABEL_ESTADO[t.estado]}</strong></td>
      </tr>
      <tr>
        <td style="padding: 4px 12px 4px 0; color: #6b7280;">Empresa de transporte:</td>
        <td style="padding: 4px 0;">${esc(t.empresa.nombre)}</td>
      </tr>
    </table>
    <p>Podés revisar el ticket en: <a href="${linkTicket(t.numero)}">${linkTicket(t.numero)}</a></p>
  `;
}

function htmlDatosViaje(t: TicketMailData): string {
  const observaciones = t.observaciones
    ? `<tr><td style="padding: 4px 12px 4px 0; color: #6b7280;">Observaciones:</td><td style="padding: 4px 0;">${esc(t.observaciones)}</td></tr>`
    : '';
  return `
    <h2 style="margin: 16px 0 8px; font-size: 15px;">Datos del viaje</h2>
    <table cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
      <tr>
        <td style="padding: 4px 12px 4px 0; color: #6b7280;">Origen:</td>
        <td style="padding: 4px 0;">${esc(t.origen)}</td>
      </tr>
      <tr>
        <td style="padding: 4px 12px 4px 0; color: #6b7280;">Destino:</td>
        <td style="padding: 4px 0;">${esc(t.destino)}</td>
      </tr>
      <tr>
        <td style="padding: 4px 12px 4px 0; color: #6b7280;">Fecha y hora:</td>
        <td style="padding: 4px 0;">${fechaTexto(t.fechaHora)}</td>
      </tr>
      <tr>
        <td style="padding: 4px 12px 4px 0; color: #6b7280;">Motivo del viaje:</td>
        <td style="padding: 4px 0;">${esc(t.motivo)}</td>
      </tr>
      ${observaciones}
    </table>
  `;
}

function htmlPie(): string {
  return `
    <p style="margin-top: 24px; color: #9ca3af; font-size: 12px;">
      Este es un correo automático del portal de gestión de transporte TransportWeb. No respondas a este mensaje.
    </p>
  `;
}

function htmlMail(cuerpo: string): string {
  return `
    <div style="font-family: Arial, Helvetica, sans-serif; font-size: 14px; color: #111827; line-height: 1.5;">
      ${cuerpo}
      ${htmlPie()}
    </div>
  `;
}

/* ------------------------------------------------------------------ */
/* Funciones de notificación                                            */
/* ------------------------------------------------------------------ */

/**
 * Ticket creado: avisa al APROBADOR asignado para que revise y resuelva.
 * Para los interesados (titulares/delegados que no son el resolutor),
 * se usa un cuerpo de mail diferente que solo notifica sin pedir acción.
 * Devuelve false si no hay aprobador asignado o si no se pudo enviar.
 */
export async function mailTicketCreado(t: TicketMailCreadoData): Promise<boolean> {
  if (!t.aprobador?.email) {
    console.warn(`[mail] Ticket #${t.numero} creado sin aprobador asignado; nadie fue notificado.`);
    return false;
  }

  const saludo = t.esInteresado
    ? `Hola ${esc(t.aprobador.nombre)},`
    : `Hola ${esc(t.aprobador.nombre)},`;
  const mensajePrincipal = t.esInteresado
    ? `El usuario <strong>${esc(t.usuario.nombre)}</strong> creó un ticket de transporte que quedó pendiente. El ticket será resuelto por otro miembro del grupo.`
    : `El usuario <strong>${esc(t.usuario.nombre)}</strong> creó un ticket de transporte que quedó pendiente de tu aprobación.`;

  const cuerpo = `
    ${saludo}
    ${mensajePrincipal}
    ${htmlEncabezado(t)}
    ${htmlDatosViaje(t)}
  `;

  return enviarMail(
    [t.aprobador.email],
    t.esInteresado
      ? `Notificación: ticket de transporte #${t.numero}`
      : `Nuevo ticket de transporte #${t.numero} pendiente de aprobación`,
    htmlMail(cuerpo)
  );
}

/**
 * Ticket ACEPTADO: avisa al USUARIO y al APROBADOR (mail interno) y, por
 * separado, a la EMPRESA DE TRANSPORTE con los datos del traslado.
 * También notifica a otros titulares y delegados del grupo (interesados).
 * Devuelve false si alguno de los dos envíos principales falla.
 */
export async function mailTicketAceptado(t: TicketMailData): Promise<boolean> {
  const internos: string[] = [
    t.usuario.email,
    ...(t.aprobador?.email ? [t.aprobador.email] : []),
    ...(t.interesados?.map((i) => i.email) ?? []),
  ];

  // 1) Mail para el usuario, el aprobador y los interesados
  const cuerpoInterno = `
    <p>Hola ${esc(t.usuario.nombre)},</p>
    <p>Tu ticket de transporte fue <strong>ACEPTADO</strong>${t.aprobador ? ` por ${esc(t.aprobador.nombre)}` : ''}. La empresa de transporte fue notificada y organizará el traslado.</p>
    ${htmlEncabezado(t)}
    ${htmlDatosViaje(t)}
  `;

  // 2) Mail para la empresa de transporte (sin link interno ni mails de empleados)
  const cuerpoEmpresa = `
    <p>Hola ${esc(t.empresa.nombre)},</p>
    <p>Se aprobó un nuevo pedido de transporte. Por favor coordinen el traslado con los siguientes datos.</p>
    <p><strong>Ticket de transporte #${t.numero}</strong> — Pasajero: <strong>${esc(t.usuario.nombre)}</strong></p>
    ${htmlDatosViaje(t)}
  `;

  const [okInterno, okEmpresa] = await Promise.all([
    enviarMail(internos, `Ticket de transporte #${t.numero} aceptado`, htmlMail(cuerpoInterno)),
    enviarMail([t.empresa.mail], `Nuevo pedido de transporte #${t.numero}`, htmlMail(cuerpoEmpresa)),
  ]);

  return okInterno && okEmpresa;
}
/**
 * Ticket DENEGADO: avisa al USUARIO y al APROBADOR con el motivo del rechazo.
 * También notifica a otros titulares y delegados del grupo (interesados).
 * No hay mail a la empresa para tickets denegados.
 * Devuelve false si no se pudo enviar.
 */
export async function mailTicketRechazado(t: TicketMailData): Promise<boolean> {
  const destinatarios: string[] = [t.usuario.email];
  if (t.aprobador?.email) destinatarios.push(t.aprobador.email);
  if (t.interesados?.length) destinatarios.push(...t.interesados.map((i) => i.email));

  const motivo = t.motivoRechazo?.trim() ? t.motivoRechazo.trim() : 'No se indicó un motivo.';

  const cuerpo = `
    <p>Hola ${esc(t.usuario.nombre)},</p>
    <p>Tu ticket de transporte fue <strong>DENEGADO</strong>${t.aprobador ? ` por ${esc(t.aprobador.nombre)}` : ''}.</p>
    <p><strong>Motivo del rechazo:</strong> ${esc(motivo)}</p>
    ${htmlEncabezado(t)}
    ${htmlDatosViaje(t)}
  `;

  return enviarMail(destinatarios, `Ticket de transporte #${t.numero} denegado`, htmlMail(cuerpo));
}
