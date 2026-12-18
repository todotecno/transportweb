import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Seed de desarrollo para demo.
 *
 * Cubre los flujos relevantes:
 * - ADMIN: ve la bandeja completa (incluye tickets de usuarios sin grupo).
 * - APROBADOR titular + delegado del mismo grupo: ambos ven sus tickets.
 * - Usuario SIN grupo: su ticket cae en la bandeja de un ADMIN.
 * - ADMINISTRACION: acceso solo a /dashboard/management (ABM transportistas + tickets del mes).
 *
 * Nota: el sistema de acceso final es SSO (Google/Microsoft, ver Idea.txt).
 * No hay contraseñas: el login de desarrollo usa cookies de sesión firmadas.
 *
 * PRODUCCIÓN: este seed NO debe ejecutarse en producción, salvo para demos con RUN_SEED_IN_PROD=true.
 */
async function main() {
  // Guard: NO ejecutar seed en producción (excepto demos)
  if (process.env.NODE_ENV === 'production' && process.env.RUN_SEED_IN_PROD !== 'true') {
    throw new Error('⚠️  El seed está deshabilitado en producción. Abortando.');
  }

  // Clean existing data
  await prisma.ticket.deleteMany();
  await prisma.grupoAprobador.deleteMany();
  await prisma.transportista.deleteMany();
  await prisma.usuario.deleteMany();
  await prisma.grupo.deleteMany();

  // Create Group (upsert para re-ejecución)
  const grupo = await prisma.grupo.upsert({
    where: { id: 'seed-grupo-prueba' },
    update: { nombre: 'Grupo de Prueba' },
    create: { id: 'seed-grupo-prueba', nombre: 'Grupo de Prueba' },
  });

  // Create Admin (upsert para re-ejecución)
  const admin = await prisma.usuario.upsert({
    where: { email: 'admin@example.com' },
    update: { nombre: 'Administrador', rol: 'ADMIN', grupoId: null },
    create: {
      email: 'admin@example.com',
      nombre: 'Administrador',
      rol: 'ADMIN',
    },
  });

  // Create ADMINISTRACION (upsert para permitir re-ejecución del seed)
  const administracion = await prisma.usuario.upsert({
    where: { email: 'administracion@example.com' },
    update: { nombre: 'Administración', rol: 'ADMINISTRACION' },
    create: {
      email: 'administracion@example.com',
      nombre: 'Administración',
      rol: 'ADMINISTRACION',
    },
  });

  // Create Approvers (titular y delegado del grupo) - upsert para re-ejecución
  const aprobador = await prisma.usuario.upsert({
    where: { email: 'aprobador@example.com' },
    update: { nombre: 'Aprobador', rol: 'APROBADOR', grupoId: null },
    create: {
      email: 'aprobador@example.com',
      nombre: 'Aprobador',
      rol: 'APROBADOR',
    },
  });

  const aprobadorDelegado = await prisma.usuario.upsert({
    where: { email: 'aprobador2@example.com' },
    update: { nombre: 'Aprobador 2 (delegado)', rol: 'APROBADOR', grupoId: null },
    create: {
      email: 'aprobador2@example.com',
      nombre: 'Aprobador 2 (delegado)',
      rol: 'APROBADOR',
    },
  });

  // Assign Approver to Group (con delegado) - upsert
  await prisma.grupoAprobador.upsert({
    where: { grupoId_aprobadorId: { grupoId: grupo.id, aprobadorId: aprobador.id } },
    update: { delegadoId: aprobadorDelegado.id },
    create: {
      grupoId: grupo.id,
      aprobadorId: aprobador.id,
      delegadoId: aprobadorDelegado.id,
    },
  });

  // Create Normal Users (con grupo) - upsert
  const user1 = await prisma.usuario.upsert({
    where: { email: 'user1@example.com' },
    update: { nombre: 'Usuario 1', rol: 'NORMAL', grupoId: grupo.id },
    create: {
      email: 'user1@example.com',
      nombre: 'Usuario 1',
      rol: 'NORMAL',
      grupoId: grupo.id,
    },
  });

  const user2 = await prisma.usuario.upsert({
    where: { email: 'user2@example.com' },
    update: { nombre: 'Usuario 2', rol: 'NORMAL', grupoId: grupo.id },
    create: {
      email: 'user2@example.com',
      nombre: 'Usuario 2',
      rol: 'NORMAL',
      grupoId: grupo.id,
    },
  });

  // Create Normal User SIN grupo: sus tickets caen en la bandeja de un ADMIN - upsert
  const user3 = await prisma.usuario.upsert({
    where: { email: 'user3@example.com' },
    update: { nombre: 'Usuario 3 (sin grupo)', rol: 'NORMAL', grupoId: null },
    create: {
      email: 'user3@example.com',
      nombre: 'Usuario 3 (sin grupo)',
      rol: 'NORMAL',
    },
  });

  // Create Transportista - upsert
  const transportista = await prisma.transportista.upsert({
    where: { mail: 'info@express.com' },
    update: { nombre: 'Transportes Express', contactoMail: 'soporte@express.com', contactoTel: '123456789' },
    create: {
      nombre: 'Transportes Express',
      mail: 'info@express.com',
      contactoMail: 'soporte@express.com',
      contactoTel: '123456789',
    },
  });

  // Create Tickets for demo (varios estados y usuarios)
  const ahora = new Date();
  const unaHora = new Date(ahora.getTime() + 60 * 60 * 1000);

  // Ticket PENDIENTE (user1) - aprobador: aprobador@example.com
  await prisma.ticket.create({
    data: {
      creadorId: user1.id,
      transportistaId: transportista.id,
      origen: 'Palermo, Buenos Aires',
      origenLat: -34.6037,
      origenLng: -58.3817,
      destino: 'Recoleta, Buenos Aires',
      destinoLat: -34.6097,
      destinoLng: -58.3841,
      fechaHora: unaHora,
      motivo: 'Reunión de negocios - entrega de documentos',
      observaciones: 'Llevar bolsa con documentos importantes',
      estado: 'PENDIENTE',
    },
  });

  // Ticket ACEPTADO (user2) - aprobador: aprobador2@example.com (delegado)
  await prisma.ticket.create({
    data: {
      creadorId: user2.id,
      transportistaId: transportista.id,
      origen: 'Belgrano, Buenos Aires',
      origenLat: -34.5597,
      origenLng: -58.4442,
      destino: 'Microcentro, Buenos Aires',
      destinoLat: -34.6037,
      destinoLng: -58.3817,
      fechaHora: ahora,
      motivo: 'Traslado a oficina - entrega de mercadería',
      observaciones: 'Paquetes: 3 cajas pequeñas',
      estado: 'ACEPTADO',
      aprobadorId: aprobador.id,
    },
  });

  // Ticket PENDIENTE (user3 - sin grupo, va a ADMIN)
  await prisma.ticket.create({
    data: {
      creadorId: user3.id,
      transportistaId: transportista.id,
      origen: 'San Telmo, Buenos Aires',
      origenLat: -34.6066,
      origenLng: -58.3738,
      destino: 'Almagro, Buenos Aires',
      destinoLat: -34.7662,
      destinoLng: -58.4716,
      fechaHora: new Date(ahora.getTime() + 2 * 60 * 60 * 1000),
      motivo: 'Visita médica - traslado urgente',
      estado: 'PENDIENTE',
    },
  });

  // Ticket DENEGADO
  await prisma.ticket.create({
    data: {
      creadorId: user1.id,
      transportistaId: transportista.id,
      origen: 'Cabaña, Buenos Aires',
      origenLat: -34.5555,
      origenLng: -58.4547,
      destino: 'Villa Devoto, Buenos Aires',
      destinoLat: -34.5889,
      destinoLng: -58.4821,
      fechaHora: new Date(ahora.getTime() + 24 * 60 * 60 * 1000),
      motivo: 'Traslado fuera de horario',
      observaciones: 'Viaje nocturno tardío',
      estado: 'DENEGADO',
      motivoRechazo: 'Fuera del horario de operación (solo 8hs a 18hs)',
      aprobadorId: aprobador.id,
    },
  });

  console.log('Seed completed successfully with users, transportista, grupo, grupo_aprobador, and tickets');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  })
  .then(() => {
    // Allow process to exit cleanly after disconnection
  });