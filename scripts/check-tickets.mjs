import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const tickets = await prisma.ticket.findMany({
  orderBy: { id: 'desc' },
  take: 10,
  select: { id: true, numero: true, estado: true, creadorId: true, aprobadorId: true }
});
console.log(JSON.stringify(tickets, null, 2));
await prisma.$disconnect();