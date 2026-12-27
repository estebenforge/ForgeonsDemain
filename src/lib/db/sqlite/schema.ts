// Schéma SQLite (dialecte compatible Cloudflare D1).
// Choix MVP assumé : les entités de tête (users, programs, costings, simulations,
// evaluations, propositions) sont des lignes ; l'arbre profond d'un programme
// (blocs → chapitres → intentions → mesures) et le détail d'un chiffrage sont
// stockés en colonnes JSON. La normalisation fine (requêtes cross-programme sur
// les mesures, lignée) viendra quand on en aura besoin (V3+), sans changer
// l'interface DataStore.
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  email    TEXT,
  badge    TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS memberships (
  program_id TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  role       TEXT NOT NULL,
  PRIMARY KEY (program_id, user_id)
);

CREATE TABLE IF NOT EXISTS programs (
  id             TEXT PRIMARY KEY,
  slug           TEXT UNIQUE NOT NULL,
  title          TEXT NOT NULL,
  owner_id       TEXT NOT NULL,
  visibility     TEXT NOT NULL,
  version        TEXT NOT NULL,
  avant_propos   TEXT NOT NULL,
  resume         TEXT NOT NULL,
  stars          INTEGER NOT NULL DEFAULT 0,
  forks          INTEGER NOT NULL DEFAULT 0,
  forked_from    TEXT,
  blocs          TEXT NOT NULL,          -- JSON: Bloc[]
  premiers_jours TEXT,                   -- JSON: PremiersJours | null
  macro_budget   TEXT                    -- JSON: MacroBudget | null
);

CREATE TABLE IF NOT EXISTS costings (
  id                 TEXT PRIMARY KEY,
  program_id         TEXT NOT NULL,
  kind               TEXT NOT NULL,       -- budget | ecologie
  is_official        INTEGER NOT NULL DEFAULT 0,
  methodology_version TEXT NOT NULL,
  author_id          TEXT NOT NULL,
  author_label       TEXT NOT NULL,
  data               TEXT NOT NULL        -- JSON: { budget?, ecologie? }
);

CREATE TABLE IF NOT EXISTS simulations (
  id         TEXT PRIMARY KEY,
  program_id TEXT NOT NULL,
  kind       TEXT NOT NULL,
  label      TEXT NOT NULL,
  resume     TEXT NOT NULL,
  votes      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS evaluations (
  id           TEXT PRIMARY KEY,
  program_id   TEXT NOT NULL,
  kind         TEXT NOT NULL,
  author_label TEXT NOT NULL,
  author_badge TEXT,
  resume       TEXT NOT NULL,
  is_reference INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS propositions (
  id              TEXT PRIMARY KEY,
  number          INTEGER NOT NULL,
  program_id      TEXT NOT NULL,
  kind            TEXT NOT NULL,
  target_label    TEXT NOT NULL,
  author_id       TEXT NOT NULL,
  state           TEXT NOT NULL,
  created_label   TEXT NOT NULL,
  avant           TEXT,
  apres           TEXT,
  impact          TEXT,
  attest_atteste  INTEGER,
  attest_conteste INTEGER,
  stars           INTEGER,
  payload         TEXT
);

CREATE TABLE IF NOT EXISTS citizen_budgets (
  id           TEXT PRIMARY KEY,
  program_id   TEXT NOT NULL,
  program_slug TEXT NOT NULL,
  owner_id     TEXT NOT NULL,
  title        TEXT NOT NULL,
  description  TEXT,
  macro        TEXT,                        -- JSON: MacroBudget | null
  overrides    TEXT NOT NULL DEFAULT '{}',  -- JSON: Record<measureId, CitizenMeasureOverride>
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS citizen_budget_members (
  citizen_budget_id TEXT NOT NULL,
  user_id           TEXT NOT NULL,
  role              TEXT NOT NULL,          -- proprietaire | contributeur
  PRIMARY KEY (citizen_budget_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_costings_program ON costings (program_id, kind);
CREATE INDEX IF NOT EXISTS idx_simulations_program ON simulations (program_id, kind);
CREATE INDEX IF NOT EXISTS idx_evaluations_program ON evaluations (program_id, kind);
CREATE INDEX IF NOT EXISTS idx_propositions_program ON propositions (program_id);
CREATE INDEX IF NOT EXISTS idx_citizen_budgets_program ON citizen_budgets (program_id);

CREATE TABLE IF NOT EXISTS program_versions (
  id           TEXT PRIMARY KEY,
  program_id   TEXT NOT NULL,
  version      TEXT NOT NULL,
  blocs        TEXT NOT NULL,
  avant_propos TEXT NOT NULL,
  macro_budget TEXT,
  message      TEXT,
  created_by   TEXT NOT NULL,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_program_versions_program ON program_versions (program_id, created_at);

CREATE TABLE IF NOT EXISTS proposition_votes (
  proposition_id TEXT NOT NULL,
  user_id        TEXT NOT NULL,
  vote           TEXT NOT NULL,  -- oui | non
  PRIMARY KEY (proposition_id, user_id)
);

CREATE TABLE IF NOT EXISTS verification_tokens (
  identifier TEXT NOT NULL,
  token      TEXT NOT NULL UNIQUE,
  expires    TEXT NOT NULL,
  PRIMARY KEY (identifier, token)
);
`;
