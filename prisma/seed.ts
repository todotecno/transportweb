import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Seed de desarrollo.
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
 * PRODUCCIÓN: este seed NO debe ejecutarse en producción.
 */
async function main() {
  // Guard: NO ejecutar seed en producción
  if (process.env.NODE_ENV === 'production') {
    console.warn('⚠️  El seed está deshabilitado en producción. Abortando.');
    return;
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
  await prisma.usuario.upsert({
    where: { email: 'admin@example.com' },
    update: { nombre: 'Administrador', rol: 'ADMIN', grupoId: null },
    create: {
      email: 'admin@example.com',
      nombre: 'Administrador',
      rol: 'ADMIN',
    },
  });

  // Create ADMINISTRACION (upsert para permitir re-ejecución del seed)
  await prisma.usuario.upsert({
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
  await prisma.usuario.upsert({
    where: { email: 'user1@example.com' },
    update: { nombre: 'Usuario 1', rol: 'NORMAL', grupoId: grupo.id },
    create: {
      email: 'user1@example.com',
      nombre: 'Usuario 1',
      rol: 'NORMAL',
      grupoId: grupo.id,
    },
  });

  await prisma.usuario.upsert({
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
  await prisma.usuario.upsert({
    where: { email: 'user3@example.com' },
    update: { nombre: 'Usuario 3 (sin grupo)', rol: 'NORMAL', grupoId: null },
    create: {
      email: 'user3@example.com',
      nombre: 'Usuario 3 (sin grupo)',
      rol: 'NORMAL',
    },
  });

  // Create Transportista - upsert
  await prisma.transportista.upsert({
    where: { mail: 'info@express.com' },
    update: { nombre: 'Transportes Express', contactoMail: 'soporte@express.com', contactoTel: '123456789' },
    create: {
      nombre: 'Transportes Express',
      mail: 'info@express.com',
      contactoMail: 'soporte@express.com',
      contactoTel: '123456789',
    },
  });

  console.log('Seed completed successfully');
}

main()
  .then(() => {
    console.log('Seed completed successfully');
  })
  .catch((e) => {
    console.error(e);
    return Promise.reject(e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
