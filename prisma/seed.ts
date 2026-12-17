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
 */
async function main() {
  // Clean existing data
  await prisma.ticket.deleteMany();
  await prisma.grupoAprobador.deleteMany();
  await prisma.transportista.deleteMany();
  await prisma.usuario.deleteMany();
  await prisma.grupo.deleteMany();

  // Create Group
  const grupo = await prisma.grupo.create({
    data: { nombre: 'Grupo de Prueba' },
  });

  // Create Admin
  await prisma.usuario.create({
    data: {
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

  // Create Approvers (titular y delegado del grupo)
  const aprobador = await prisma.usuario.create({
    data: {
      email: 'aprobador@example.com',
      nombre: 'Aprobador',
      rol: 'APROBADOR',
    },
  });

  const aprobadorDelegado = await prisma.usuario.create({
    data: {
      email: 'aprobador2@example.com',
      nombre: 'Aprobador 2 (delegado)',
      rol: 'APROBADOR',
    },
  });

  // Assign Approver to Group (con delegado)
  await prisma.grupoAprobador.create({
    data: {
      grupoId: grupo.id,
      aprobadorId: aprobador.id,
      delegadoId: aprobadorDelegado.id,
    },
  });

  // Create Normal Users (con grupo)
  await prisma.usuario.create({
    data: {
      email: 'user1@example.com',
      nombre: 'Usuario 1',
      rol: 'NORMAL',
      grupoId: grupo.id,
    },
  });

  await prisma.usuario.create({
    data: {
      email: 'user2@example.com',
      nombre: 'Usuario 2',
      rol: 'NORMAL',
      grupoId: grupo.id,
    },
  });

  // Create Normal User SIN grupo: sus tickets caen en la bandeja de un ADMIN
  await prisma.usuario.create({
    data: {
      email: 'user3@example.com',
      nombre: 'Usuario 3 (sin grupo)',
      rol: 'NORMAL',
    },
  });

  // Create Transportista
  await prisma.transportista.create({
    data: {
      nombre: 'Transportes Express',
      mail: 'info@express.com',
      contactoMail: 'soporte@express.com',
      contactoTel: '123456789',
    },
  });

  console.log('Seed completed successfully');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
