import type { DataStore } from "./types";
import { MemoryStore } from "./memory-store";
import { PrismaStore } from "./prisma/store";
import { SqliteStore } from "./sqlite/store";

// Sélection de l'implémentation du store (point unique de bascule, zéro lock-in).
// - DB_DRIVER=memory → MemoryStore (build Next.js & tests unitaires)
// - DB_DRIVER=postgres ou DATABASE_URL=postgresql://... → PrismaStore (PostgreSQL 18)
// - sinon → SqliteStore (fallback local legacy)
let store: DataStore | null = null;

export function getStore(): DataStore {
  if (!store) {
    const driver = process.env.DB_DRIVER?.toLowerCase();
    const url = process.env.DATABASE_URL ?? "";
    if (driver === "memory") {
      store = new MemoryStore();
    } else if (
      driver === "postgres" ||
      driver === "postgresql" ||
      url.startsWith("postgres://") ||
      url.startsWith("postgresql://")
    ) {
      store = new PrismaStore();
    } else if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Configuration base de données invalide en production : DATABASE_URL PostgreSQL requis (fallback SQLite désactivé en prod).",
      );
    } else {
      store = new SqliteStore();
    }
  }
  return store;
}

export type { DataStore } from "./types";
