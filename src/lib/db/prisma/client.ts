import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: Pool;
};

/**
 * Client Prisma 7 (client TypeScript pur sans moteur Rust) connecté à PostgreSQL 18
 * via `@prisma/adapter-pg`. Pool dimensionné pour un conteneur 0.5 vCPU / 384 MiB.
 * Jamais importé hors de `src/lib/db/prisma/`.
 */
export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL manquant pour le driver PostgreSQL/Prisma.");
    }
    const pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    // Empêche un crash uncaughtException si PostgreSQL redémarre ou coupe une connexion idle.
    pool.on("error", (err) => {
      console.error("[pg-pool] Erreur inattendue sur un client PostgreSQL inactif:", err);
    });
    const adapter = new PrismaPg(pool);
    globalForPrisma.pgPool = pool;
    globalForPrisma.prisma = new PrismaClient({ adapter });
  }
  return globalForPrisma.prisma;
}
