import type { DataStore } from "./types";
import { MemoryStore } from "./memory-store";
import { SqliteStore } from "./sqlite/store";

// Sélection de l'implémentation du store. Point unique de bascule : passer de
// SQLite (défaut) à un adaptateur Postgres (Neon) revient à ajouter une classe
// ici, sans rien réécrire ailleurs. Aucune API propriétaire.
//
// DB_DRIVER=memory force le store en mémoire (utile pour un test sans fichier).
let store: DataStore | null = null;

export function getStore(): DataStore {
  if (!store) {
    store =
      process.env.DB_DRIVER === "memory" ? new MemoryStore() : new SqliteStore();
  }
  return store;
}

export type { DataStore } from "./types";
