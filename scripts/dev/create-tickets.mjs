// Script de desarrollo: crea tickets de prueba para user1 y user2.
// Uso: node scripts/dev/create-tickets.mjs
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Get users
  const user1 = await prisma.usuario.findUnique({ where: { email: 'user1@example.com' } });
  const user2 = await prisma.usuario.findUnique({ where: { email: 'user2@example.com' } });
  const transportista = await prisma.transportista.findFirst();

  if (!user1 || !user2 || !transportista) {
    console.log('Missing data');
    return;
  }

  // Create tickets
  const ticket1 = await prisma.ticket.create({
    data: {
      origen: 'Madrid',
      destino: 'Barcelona',
      fechaHora: new Date('2026-12-20T08:00:00'),
      motivo: 'Reunión de trabajo',
      observaciones: 'Viaje de prueba 1',
      estado: 'PENDIENTE',
      creadorId: user1.id,
      transportistaId: transportista.id,
    },
  });

  const ticket2 = await prisma.ticket.create({
    data: {
      origen: 'Sevilla',
      destino: 'Valencia',
      fechaHora: new Date('2026-12-22T10:00:00'),
      motivo: 'Evento corporativo',
      observaciones: 'Viaje de prueba 2',
      estado: 'PENDIENTE',
      creadorId: user2.id,
      transportistaId: transportista.id,
    },
  });

  console.log('Tickets creados:', ticket1.numero, ticket2.numero);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
