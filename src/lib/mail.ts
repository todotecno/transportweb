/**
 * Envío de mails automáticos de tickets (PLACEHOLDER).
 *
 * Cada vez que un ticket se crea, se aprueba o se rechaza se notifica por mail
 * al usuario creador y al aprobador, y además:
 *  - Al ACEPTAR: la empresa de transporte recibe la data del traslado.
 *  - Al DENEGAR: el usuario recibe el motivo del rechazo.
 *
 * TODO: Implementar el envío real con nodemailer/SMTP cuando se configuren
 * las variables SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS y EMAIL_FROM
 * (ver .env.example). Por ahora se loguea la notificación para seguimiento.
 */

export interface MailDestinatario {
  rol: 'USUARIO' | 'APROBADOR' | 'TRANSPORTISTA';
  nombre: string;
  mail: string;
}

export interface MailTicketPayload {
  ticketId: number;
  estado: 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';
  motivoRechazo?: string;
  destinatarios: MailDestinatario[];
  resumen: {
    trayecto: string;
    empresa: string;
    fechaHora: Date;
    motivo: string;
    observaciones?: string;
  };
  /** Link para revisar el ticket en la web (se loguea; pendiente de página de detalle real) */
  linkRevision: string;
}

export async function enviarMailTicket(payload: MailTicketPayload): Promise<void> {
  console.log(`📧 [MAIL PLACEHOLDER] Ticket #${payload.ticketId} — estado: ${payload.estado}`);
  for (const d of payload.destinatarios) {
    console.log(`  → ${d.rol}: ${d.nombre} (${d.mail})`);
  }
  console.log('  → Trayecto:', payload.resumen.trayecto);
  console.log('  → Empresa:', payload.resumen.empresa);
  console.log('  → Fecha:', payload.resumen.fechaHora.toLocaleString('es-ES'));
  console.log('  → Motivo:', payload.resumen.motivo);
  if (payload.resumen.observaciones) {
    console.log('  → Obs:', payload.resumen.observaciones);
  }
  if (payload.motivoRechazo) {
    console.log('  → Motivo de rechazo:', payload.motivoRechazo);
  }
  console.log('  → Link para revisar en la web:', payload.linkRevision);

  // TODO: Implementar envío real con nodemailer/SMTP cuando se configure
  // await sendMail({ to: payload.destinatarios.map(d => d.mail), ... });
}
