import { Prisma, PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export { prisma };

/**
 * Indica si un error lanzado por Prisma se debe a que la base de datos
 * no está disponible (server caído, sin conexión, etc.).
 * Cubre:
 *  - PrismaClientInitializationError (no pudo conectar al iniciar)
 *  - PrismaClientKnownRequestError P1001 (Can't reach database server)
 *  - PrismaClientKnownRequestError P1002 (Can't reach database in transaction)
 */
export function esErrorDBNoDisponible(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) return true;
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === 'P1001' || error.code === 'P1002')
  ) {
    return true;
  }
  return false;
}
