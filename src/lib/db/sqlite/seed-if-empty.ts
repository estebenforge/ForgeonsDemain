import type { Client, InArgs } from "@libsql/client";
import {
  COSTINGS,
  EVALUATIONS,
  MEMBERSHIPS,
  PROGRAMS,
  PROPOSITIONS,
  SIMULATIONS,
  USERS,
} from "../seed";

// Insère les données factices SI la base est vide. Idempotent : au prochain
// démarrage, les données déjà présentes (y compris les éditions futures) sont
// conservées. Ce fichier est le pont entre le jeu de seed en objets TS et SQLite.
export async function seedIfEmpty(db: Client): Promise<void> {
  const { rows } = await db.execute("SELECT COUNT(*) AS n FROM programs");
  if (Number(rows[0]?.n ?? 0) > 0) return;

  const stmts: { sql: string; args: InArgs }[] = [];

  for (const u of USERS) {
    stmts.push({
      sql: "INSERT INTO users (id, name, email, badge, verified) VALUES (?, ?, ?, ?, ?)",
      args: [u.id, u.name, u.email ?? null, u.badge, u.verified ? 1 : 0],
    });
  }

  for (const m of MEMBERSHIPS) {
    stmts.push({
      sql: "INSERT INTO memberships (program_id, user_id, role) VALUES (?, ?, ?)",
      args: [m.programId, m.userId, m.role],
    });
  }

  for (const p of PROGRAMS) {
    stmts.push({
      sql: `INSERT INTO programs
        (id, slug, title, owner_id, visibility, version, avant_propos, resume,
         stars, forks, forked_from, blocs, premiers_jours)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        p.id,
        p.slug,
        p.title,
        p.ownerId,
        p.visibility,
        p.version,
        p.avantPropos,
        p.resume,
        p.stars,
        p.forks,
        p.forkedFrom ?? null,
        JSON.stringify(p.blocs),
        p.premiersJours ? JSON.stringify(p.premiersJours) : null,
      ],
    });
  }

  for (const c of COSTINGS) {
    const data = c.budget ? { budget: c.budget } : { ecologie: c.ecologie };
    stmts.push({
      sql: `INSERT INTO costings
        (id, program_id, kind, is_official, methodology_version, author_id, author_label, data)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        c.id,
        c.programId,
        c.kind,
        c.isOfficial ? 1 : 0,
        c.methodologyVersion,
        c.authorId,
        c.authorLabel,
        JSON.stringify(data),
      ],
    });
  }

  for (const s of SIMULATIONS) {
    stmts.push({
      sql: "INSERT INTO simulations (id, program_id, kind, label, resume, votes) VALUES (?, ?, ?, ?, ?, ?)",
      args: [s.id, s.programId, s.kind, s.label, s.resume, s.votes],
    });
  }

  for (const e of EVALUATIONS) {
    stmts.push({
      sql: `INSERT INTO evaluations
        (id, program_id, kind, author_label, author_badge, resume, is_reference)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        e.id,
        e.programId,
        e.kind,
        e.authorLabel,
        e.authorBadge ?? null,
        e.resume,
        e.isReference ? 1 : 0,
      ],
    });
  }

  for (const pr of PROPOSITIONS) {
    stmts.push({
      sql: `INSERT INTO propositions
        (id, number, program_id, kind, target_label, author_id, state, created_label,
         avant, apres, impact, attest_atteste, attest_conteste, stars, payload)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        pr.id,
        pr.number,
        pr.programId,
        pr.kind,
        pr.targetLabel,
        pr.authorId,
        pr.state,
        pr.createdLabel,
        pr.avant ?? null,
        pr.apres ?? null,
        pr.impact ?? null,
        pr.attestations?.atteste ?? null,
        pr.attestations?.conteste ?? null,
        pr.stars ?? null,
        pr.payload ? JSON.stringify(pr.payload) : null,
      ],
    });
  }

  await db.batch(stmts, "write");
}
