import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // Clean existing data
  await prisma.ticket.deleteMany();
  await prisma.grupoAprobador.deleteMany();
  await prisma.transportista.deleteMany();
  await prisma.usuario.deleteMany();
  await prisma.grupo.deleteMany();

  const hashPassword = async (plain: string) => bcrypt.hash(plain, 10);

  // Create Group
  const grupo = await prisma.grupo.create({
    data: { nombre: 'Grupo de Prueba' },
  });

  // Create Admin
  await prisma.usuario.create({
    data: {
      email: 'admin@example.com',
      nombre: 'Administrador',
      password: await hashPassword('password123'),
      rol: 'ADMIN',
    },
  });

  // Create Approver
  const aprobador = await prisma.usuario.create({
    data: {
      email: 'aprobador@example.com',
      nombre: 'Aprobador',
      password: await hashPassword('password123'),
      rol: 'APROBADOR',
    },
  });

  // Assign Approver to Group
  await prisma.grupoAprobador.create({
    data: {
      grupoId: grupo.id,
      aprobadorId: aprobador.id,
    },
  });

  // Create Normal Users
  await prisma.usuario.create({
    data: {
      email: 'user1@example.com',
      nombre: 'Usuario 1',
      password: await hashPassword('password123'),
      rol: 'NORMAL',
      grupoId: grupo.id,
    },
  });

  await prisma.usuario.create({
    data: {
      email: 'user2@example.com',
      nombre: 'Usuario 2',
      password: await hashPassword('password123'),
      rol: 'NORMAL',
      grupoId: grupo.id,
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
