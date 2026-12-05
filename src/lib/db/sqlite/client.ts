import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createClient, type Client } from "@libsql/client";
import { SCHEMA_SQL } from "./schema";
import { seedIfEmpty } from "./seed-if-empty";

// Client SQLite unique (libsql). Portable : l'URL vient d'une variable
// d'environnement standard (process.env), jamais d'un binding propriétaire.
// Local par défaut (fichier) ; on pourra pointer vers Turso/D1 plus tard sans
// changer une ligne d'application.
const DB_URL = process.env.DATABASE_URL ?? "file:.data/forgeons.db";

let client: Client | null = null;
let ready: Promise<void> | null = null;

function ensureDirFor(url: string) {
  if (url.startsWith("file:")) {
    const path = url.slice("file:".length);
    try {
      mkdirSync(dirname(path), { recursive: true });
    } catch {
      // dossier déjà présent — sans conséquence.
    }
  }
}

function getClient(): Client {
  if (!client) {
    ensureDirFor(DB_URL);
    client = createClient({ url: DB_URL });
  }
  return client;
}

// Migrations additives idempotentes (colonnes ajoutées après coup). ALTER TABLE
// ADD COLUMN échoue si la colonne existe déjà → on ignore cette erreur précise.
// Portable : SQL standard, aucun binding propriétaire.
async function migrate(db: Client): Promise<void> {
  const additions = [
    "ALTER TABLE programs ADD COLUMN macro_budget TEXT",
    "ALTER TABLE programs ADD COLUMN pinned_citizen_budget_id TEXT",
  ];
  for (const sql of additions) {
    try {
      await db.execute(sql);
    } catch {
      // colonne déjà présente — sans conséquence.
    }
  }
}

/** Crée le schéma et insère les données de départ une seule fois. */
export async function getReadyClient(): Promise<Client> {
  const db = getClient();
  if (!ready) {
    ready = (async () => {
      await db.execute("PRAGMA journal_mode = WAL");
      await db.execute("PRAGMA busy_timeout = 5000");
      await db.executeMultiple(SCHEMA_SQL);
      await migrate(db);
      await seedIfEmpty(db);
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  await ready;
  return db;
}
