import type { Row } from "@libsql/client";
import type {
  Badge,
  Bloc,
  Chapter,
  CitizenBudget,
  CitizenBudgetRole,
  CitizenMeasureOverride,
  Costing,
  CostingKind,
  Evaluation,
  Intention,
  MacroBudget,
  Measure,
  Membership,
  PremiersJours,
  Program,
  ProgramVersion,
  Proposition,
  PropositionKind,
  PropositionPayload,
  PropositionState,
  PropositionVote,
  Role,
  Simulation,
  User,
  Visibility,
  VoteValue,
} from "@/types";
import type { DataStore, OAuthUserInput } from "../types";
import {
  addChapterTree,
  addIntentionTree,
  addMeasureTree,
  applyBlocPatch,
  applyChapterPatch,
  applyIntentionPatch,
  applyMeasurePatch,
  insertBloc,
  type BlocPatch,
  type ChapterPatch,
  type IntentionPatch,
  type MeasurePatch,
} from "../tree-ops";
import { getReadyClient } from "./client";

// Implémentation SQLite du DataStore. Mêmes signatures que MemoryStore : les
// pages et l'éditeur ne voient aucune différence. On mappe les lignes SQL vers
// les objets du domaine (les colonnes JSON sont réhydratées).

function str(v: Row[string]): string {
  return typeof v === "string" ? v : String(v ?? "");
}
function num(v: Row[string]): number {
  return typeof v === "bigint" ? Number(v) : Number(v ?? 0);
}
function bool(v: Row[string]): boolean {
  return num(v) === 1;
}

function mapUser(r: Row): User {
  return {
    id: str(r.id),
    name: str(r.name),
    email: r.email ? str(r.email) : undefined,
    badge: str(r.badge) as Badge,
    verified: bool(r.verified),
  };
}

function mapProgram(r: Row): Program {
  const premiers = r.premiers_jours ? (JSON.parse(str(r.premiers_jours)) as PremiersJours) : undefined;
  const macro = r.macro_budget ? (JSON.parse(str(r.macro_budget)) as MacroBudget) : undefined;
  return {
    id: str(r.id),
    slug: str(r.slug),
    title: str(r.title),
    ownerId: str(r.owner_id),
    visibility: str(r.visibility) as Visibility,
    version: str(r.version),
    avantPropos: str(r.avant_propos),
    resume: str(r.resume),
    stars: num(r.stars),
    forks: num(r.forks),
    forkedFrom: r.forked_from ? str(r.forked_from) : undefined,
    blocs: JSON.parse(str(r.blocs)) as Bloc[],
    premiersJours: premiers,
    macroBudget: macro,
    pinnedCitizenBudgetId: r.pinned_citizen_budget_id ? str(r.pinned_citizen_budget_id) : undefined,
  };
}

function mapCosting(r: Row): Costing {
  const data = JSON.parse(str(r.data)) as Pick<Costing, "budget" | "ecologie">;
  return {
    id: str(r.id),
    programId: str(r.program_id),
    kind: str(r.kind) as CostingKind,
    isOfficial: bool(r.is_official),
    methodologyVersion: str(r.methodology_version),
    authorId: str(r.author_id),
    authorLabel: str(r.author_label),
    budget: data.budget,
    ecologie: data.ecologie,
  };
}

function mapSimulation(r: Row): Simulation {
  return {
    id: str(r.id),
    programId: str(r.program_id),
    kind: str(r.kind) as CostingKind,
    label: str(r.label),
    resume: str(r.resume),
    votes: num(r.votes),
  };
}

function mapEvaluation(r: Row): Evaluation {
  return {
    id: str(r.id),
    programId: str(r.program_id),
    kind: str(r.kind) as CostingKind,
    authorLabel: str(r.author_label),
    authorBadge: r.author_badge ? (str(r.author_badge) as Badge) : undefined,
    resume: str(r.resume),
    isReference: bool(r.is_reference),
  };
}

function mapProposition(r: Row): Proposition {
  const atteste = r.attest_atteste;
  const conteste = r.attest_conteste;
  return {
    id: str(r.id),
    number: num(r.number),
    programId: str(r.program_id),
    kind: str(r.kind) as PropositionKind,
    targetLabel: str(r.target_label),
    authorId: str(r.author_id),
    state: str(r.state) as PropositionState,
    createdLabel: str(r.created_label),
    avant: r.avant ? str(r.avant) : undefined,
    apres: r.apres ? str(r.apres) : undefined,
    impact: r.impact ? str(r.impact) : undefined,
    attestations:
      atteste !== null || conteste !== null
        ? { atteste: num(atteste), conteste: num(conteste) }
        : undefined,
    stars: r.stars !== null ? num(r.stars) : undefined,
    payload: r.payload ? (JSON.parse(str(r.payload)) as PropositionPayload) : undefined,
  };
}

function mapVersion(r: Row): ProgramVersion {
  return {
    id: str(r.id),
    programId: str(r.program_id),
    version: str(r.version),
    blocs: JSON.parse(str(r.blocs)) as Bloc[],
    avantPropos: str(r.avant_propos),
    macroBudget: r.macro_budget ? (JSON.parse(str(r.macro_budget)) as MacroBudget) : undefined,
    message: r.message ? str(r.message) : undefined,
    createdBy: str(r.created_by),
    createdAt: str(r.created_at),
  };
}

export class SqliteStore implements DataStore {
  async ping(): Promise<boolean> {
    const db = await getReadyClient();
    await db.execute("SELECT 1");
    return true;
  }

  async listPrograms(): Promise<Program[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute("SELECT * FROM programs ORDER BY stars DESC");
    return rows.map(mapProgram);
  }

  async listPublicPrograms(): Promise<Program[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute(
      "SELECT * FROM programs WHERE visibility = 'public' ORDER BY stars DESC",
    );
    return rows.map(mapProgram);
  }

  async listPublicProgramSlugs(): Promise<Array<{ slug: string; updatedAt?: string }>> {
    const db = await getReadyClient();
    const { rows } = await db.execute(
      "SELECT slug FROM programs WHERE visibility = 'public' ORDER BY stars DESC",
    );
    return rows.map((r) => ({ slug: str(r.slug) }));
  }

  async listUserPrograms(userId: string): Promise<Array<{ program: Program; role: Role }>> {
    const all = await this.listPrograms();
    const out: Array<{ program: Program; role: Role }> = [];
    for (const p of all) {
      const role =
        (await this.getRole(p.id, userId)) ??
        (p.ownerId === userId ? "proprietaire" : null);
      if (role) out.push({ program: p, role });
    }
    return out;
  }

  async listUserProgramSummaries(userId: string) {
    const items = await this.listUserPrograms(userId);
    return items.map(({ program, role }) => ({
      id: program.id,
      slug: program.slug,
      title: program.title,
      visibility: program.visibility,
      version: program.version,
      role,
    }));
  }

  async getProgramBySlug(slug: string): Promise<Program | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM programs WHERE slug = ? LIMIT 1",
      args: [slug],
    });
    return rows[0] ? mapProgram(rows[0]) : null;
  }

  async getProgramById(id: string): Promise<Program | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM programs WHERE id = ? LIMIT 1",
      args: [id],
    });
    return rows[0] ? mapProgram(rows[0]) : null;
  }

  async createProgram(program: Program, ownerId: string): Promise<void> {
    const db = await getReadyClient();
    await db.batch(
      [
        {
          sql: `INSERT INTO programs
            (id, slug, title, owner_id, visibility, version, avant_propos, resume,
             stars, forks, forked_from, blocs, premiers_jours)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            program.id,
            program.slug,
            program.title,
            ownerId,
            program.visibility,
            program.version,
            program.avantPropos,
            program.resume,
            program.stars,
            program.forks,
            program.forkedFrom ?? null,
            JSON.stringify(program.blocs),
            program.premiersJours ? JSON.stringify(program.premiersJours) : null,
          ],
        },
        {
          sql: "INSERT INTO memberships (program_id, user_id, role) VALUES (?, ?, ?)",
          args: [program.id, ownerId, "proprietaire"],
        },
      ],
      "write",
    );
  }

  async deleteProgram(programId: string): Promise<void> {
    const db = await getReadyClient();
    await db.batch(
      [
        {
          sql: `DELETE FROM citizen_budget_members WHERE citizen_budget_id IN
                (SELECT id FROM citizen_budgets WHERE program_id = ?)`,
          args: [programId],
        },
        {
          sql: `DELETE FROM proposition_votes WHERE proposition_id IN
                (SELECT id FROM propositions WHERE program_id = ?)`,
          args: [programId],
        },
        ...[
          "program_versions",
          "memberships",
          "costings",
          "simulations",
          "evaluations",
          "propositions",
          "citizen_budgets",
          "programs",
        ].map((table) => ({
          sql: `DELETE FROM ${table} WHERE ${table === "programs" ? "id" : "program_id"} = ?`,
          args: [programId],
        })),
      ],
      "write",
    );
  }

  async updateProgram(
    programId: string,
    patch: { title?: string; resume?: string; visibility?: Visibility },
  ): Promise<void> {
    const db = await getReadyClient();
    const current = await this.getProgramById(programId);
    if (!current) return;
    await db.execute({
      sql: "UPDATE programs SET title = ?, resume = ?, visibility = ? WHERE id = ?",
      args: [
        patch.title ?? current.title,
        patch.resume ?? current.resume,
        patch.visibility ?? current.visibility,
        programId,
      ],
    });
  }

  async getUser(id: string): Promise<User | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM users WHERE id = ? LIMIT 1",
      args: [id],
    });
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async getUserByEmail(email: string): Promise<User | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1",
      args: [email.trim()],
    });
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async updateUserName(userId: string, name: string): Promise<User | null> {
    const db = await getReadyClient();
    await db.execute({
      sql: "UPDATE users SET name = ? WHERE id = ?",
      args: [name, userId],
    });
    return this.getUser(userId);
  }

  async deleteUserAccount(userId: string): Promise<{ mode: "deleted" | "anonymized" }> {
    const db = await getReadyClient();
    await db.batch(
      [
        {
          sql: "DELETE FROM programs WHERE owner_id = ? AND visibility = 'prive'",
          args: [userId],
        },
        { sql: "DELETE FROM memberships WHERE user_id = ?", args: [userId] },
        {
          sql: "UPDATE users SET name = 'Compte supprimé', email = ?, verified = 0, badge = 'anonyme' WHERE id = ?",
          args: [`deleted-${userId}@anonymized.invalid`, userId],
        },
      ],
      "write",
    );
    return { mode: "anonymized" };
  }

  async upsertOAuthUser(input: OAuthUserInput): Promise<User> {
    const existing = await this.getUserByEmail(input.email);
    if (existing) return existing;
    const db = await getReadyClient();
    const id = `u-${crypto.randomUUID().slice(0, 12)}`;
    const email = input.email.trim().toLowerCase();
    const name = input.name || email.split("@")[0] || "Utilisateur";
    await db.execute({
      sql: "INSERT INTO users (id, name, email, badge, verified) VALUES (?, ?, ?, ?, ?)",
      args: [id, name, email, "anonyme", 0],
    });
    return { id, name, email, badge: "anonyme", verified: false };
  }

  async upsertEmailUser(email: string, name?: string): Promise<User> {
    const existing = await this.getUserByEmail(email);
    if (existing) return existing;
    const db = await getReadyClient();
    const id = `u-${crypto.randomUUID().slice(0, 12)}`;
    const norm = email.trim().toLowerCase();
    const displayName = name?.trim() || norm.split("@")[0] || "Utilisateur";
    await db.execute({
      sql: "INSERT INTO users (id, name, email, badge, verified) VALUES (?, ?, ?, ?, ?)",
      args: [id, displayName, norm, "anonyme", 0],
    });
    return { id, name: displayName, email: norm, badge: "anonyme", verified: false };
  }

  async createVerificationToken(
    identifier: string,
    tokenHash: string,
    expires: Date,
  ): Promise<void> {
    const db = await getReadyClient();
    const norm = identifier.trim().toLowerCase();
    await db.execute({
      sql: "DELETE FROM verification_tokens WHERE identifier = ? OR expires < ?",
      args: [norm, new Date().toISOString()],
    });
    await db.execute({
      sql: "INSERT INTO verification_tokens (identifier, token, expires) VALUES (?, ?, ?)",
      args: [norm, tokenHash, expires.toISOString()],
    });
  }

  async consumeVerificationToken(
    identifier: string,
    tokenHash: string,
  ): Promise<boolean> {
    const db = await getReadyClient();
    const norm = identifier.trim().toLowerCase();
    const res = await db.execute({
      sql: "DELETE FROM verification_tokens WHERE identifier = ? AND token = ? AND expires > ?",
      args: [norm, tokenHash, new Date().toISOString()],
    });
    return (res.rowsAffected ?? 0) > 0;
  }

  async listUsers(): Promise<User[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute("SELECT * FROM users");
    return rows.map(mapUser);
  }

  async getRole(programId: string, userId: string): Promise<Role | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT role FROM memberships WHERE program_id = ? AND user_id = ? LIMIT 1",
      args: [programId, userId],
    });
    return rows[0] ? (str(rows[0].role) as Role) : null;
  }

  async listMemberships(programId: string): Promise<Membership[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM memberships WHERE program_id = ?",
      args: [programId],
    });
    return rows.map((r) => ({
      programId: str(r.program_id),
      userId: str(r.user_id),
      role: str(r.role) as Role,
    }));
  }

  async listCostings(programId: string, kind: CostingKind): Promise<Costing[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM costings WHERE program_id = ? AND kind = ?",
      args: [programId, kind],
    });
    return rows.map(mapCosting);
  }

  async getOfficialCosting(programId: string, kind: CostingKind): Promise<Costing | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM costings WHERE program_id = ? AND kind = ? AND is_official = 1 LIMIT 1",
      args: [programId, kind],
    });
    return rows[0] ? mapCosting(rows[0]) : null;
  }

  async listSimulations(programId: string, kind: CostingKind): Promise<Simulation[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM simulations WHERE program_id = ? AND kind = ? ORDER BY votes DESC",
      args: [programId, kind],
    });
    return rows.map(mapSimulation);
  }

  async listEvaluations(programId: string, kind: CostingKind): Promise<Evaluation[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM evaluations WHERE program_id = ? AND kind = ?",
      args: [programId, kind],
    });
    return rows.map(mapEvaluation);
  }

  async listPropositions(programId: string): Promise<Proposition[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM propositions WHERE program_id = ? ORDER BY number DESC",
      args: [programId],
    });
    return rows.map(mapProposition);
  }

  async getProposition(id: string): Promise<Proposition | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM propositions WHERE id = ? LIMIT 1",
      args: [id],
    });
    return rows[0] ? mapProposition(rows[0]) : null;
  }

  async createProposition(
    proposition: Omit<Proposition, "number">,
  ): Promise<Proposition> {
    const db = await getReadyClient();
    const { rows } = await db.execute("SELECT COALESCE(MAX(number), 0) + 1 AS n FROM propositions");
    const number = num(rows[0]?.n);
    const p: Proposition = { ...proposition, number };
    await db.execute({
      sql: `INSERT INTO propositions
        (id, number, program_id, kind, target_label, author_id, state, created_label,
         avant, apres, impact, attest_atteste, attest_conteste, stars, payload)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        p.id,
        p.number,
        p.programId,
        p.kind,
        p.targetLabel,
        p.authorId,
        p.state,
        p.createdLabel,
        p.avant ?? null,
        p.apres ?? null,
        p.impact ?? null,
        p.attestations?.atteste ?? null,
        p.attestations?.conteste ?? null,
        p.stars ?? null,
        p.payload ? JSON.stringify(p.payload) : null,
      ],
    });
    return p;
  }

  async updatePropositionState(id: string, state: PropositionState): Promise<void> {
    const db = await getReadyClient();
    await db.execute({
      sql: "UPDATE propositions SET state = ? WHERE id = ?",
      args: [state, id],
    });
  }

  async tryTransitionPropositionState(
    id: string,
    allowedFrom: PropositionState[],
    to: PropositionState,
  ): Promise<boolean> {
    if (allowedFrom.length === 0) return false;
    const db = await getReadyClient();
    const placeholders = allowedFrom.map(() => "?").join(", ");
    const res = await db.execute({
      sql: `UPDATE propositions SET state = ? WHERE id = ? AND state IN (${placeholders})`,
      args: [to, id, ...allowedFrom],
    });
    return (res.rowsAffected ?? 0) > 0;
  }

  async castVote(propositionId: string, userId: string, vote: VoteValue): Promise<void> {
    const db = await getReadyClient();
    await db.execute({
      sql: `INSERT INTO proposition_votes (proposition_id, user_id, vote) VALUES (?, ?, ?)
            ON CONFLICT (proposition_id, user_id) DO UPDATE SET vote = excluded.vote`,
      args: [propositionId, userId, vote],
    });
  }

  async listVotes(propositionId: string): Promise<PropositionVote[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT proposition_id, user_id, vote FROM proposition_votes WHERE proposition_id = ?",
      args: [propositionId],
    });
    return rows.map((r) => ({
      propositionId: str(r.proposition_id),
      userId: str(r.user_id),
      vote: str(r.vote) as VoteValue,
    }));
  }

  async getUserVote(propositionId: string, userId: string): Promise<VoteValue | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT vote FROM proposition_votes WHERE proposition_id = ? AND user_id = ? LIMIT 1",
      args: [propositionId, userId],
    });
    return rows[0] ? (str(rows[0].vote) as VoteValue) : null;
  }

  async ensureMembership(programId: string, userId: string, role: Role): Promise<void> {
    const db = await getReadyClient();
    await db.execute({
      sql: "INSERT OR IGNORE INTO memberships (program_id, user_id, role) VALUES (?, ?, ?)",
      args: [programId, userId, role],
    });
  }

  async setMemberRole(programId: string, userId: string, role: Role): Promise<void> {
    const db = await getReadyClient();
    await db.execute({
      sql: `INSERT INTO memberships (program_id, user_id, role) VALUES (?, ?, ?)
            ON CONFLICT (program_id, user_id) DO UPDATE SET role = excluded.role`,
      args: [programId, userId, role],
    });
  }

  async removeMember(programId: string, userId: string): Promise<void> {
    const db = await getReadyClient();
    await db.execute({
      sql: "DELETE FROM memberships WHERE program_id = ? AND user_id = ?",
      args: [programId, userId],
    });
  }

  private async mutateBlocs(
    programId: string,
    fn: (blocs: Bloc[]) => Bloc[],
  ): Promise<void> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT blocs FROM programs WHERE id = ? LIMIT 1",
      args: [programId],
    });
    if (!rows[0]) return;
    const blocs = JSON.parse(str(rows[0].blocs)) as Bloc[];
    const next = fn(blocs);
    await db.execute({
      sql: "UPDATE programs SET blocs = ? WHERE id = ?",
      args: [JSON.stringify(next), programId],
    });
  }

  async updateMeasure(
    programId: string,
    measureId: string,
    patch: MeasurePatch,
  ): Promise<void> {
    await this.mutateBlocs(programId, (blocs) =>
      applyMeasurePatch(blocs, measureId, patch),
    );
  }

  async updateIntention(
    programId: string,
    intentionId: string,
    patch: IntentionPatch,
  ): Promise<void> {
    await this.mutateBlocs(programId, (blocs) =>
      applyIntentionPatch(blocs, intentionId, patch),
    );
  }

  async updateBloc(programId: string, blocId: string, patch: BlocPatch): Promise<void> {
    await this.mutateBlocs(programId, (blocs) => applyBlocPatch(blocs, blocId, patch));
  }

  async updateChapter(
    programId: string,
    chapterId: string,
    patch: ChapterPatch,
  ): Promise<void> {
    await this.mutateBlocs(programId, (blocs) =>
      applyChapterPatch(blocs, chapterId, patch),
    );
  }

  async addBloc(programId: string, bloc: Bloc): Promise<void> {
    await this.mutateBlocs(programId, (blocs) => insertBloc(blocs, bloc));
  }

  async addChapter(programId: string, blocId: string, chapter: Chapter): Promise<void> {
    await this.mutateBlocs(programId, (blocs) =>
      addChapterTree(blocs, blocId, chapter),
    );
  }

  async addIntention(
    programId: string,
    chapterId: string,
    intention: Intention,
  ): Promise<void> {
    await this.mutateBlocs(programId, (blocs) =>
      addIntentionTree(blocs, chapterId, intention),
    );
  }

  async addMeasure(
    programId: string,
    intentionId: string,
    measure: Measure,
  ): Promise<void> {
    await this.mutateBlocs(programId, (blocs) =>
      addMeasureTree(blocs, intentionId, measure),
    );
  }

  async replaceBlocs(programId: string, blocs: Bloc[]): Promise<void> {
    await this.mutateBlocs(programId, () => blocs);
  }

  async updateAvantPropos(programId: string, avantPropos: string): Promise<void> {
    const db = await getReadyClient();
    await db.execute({
      sql: "UPDATE programs SET avant_propos = ? WHERE id = ?",
      args: [avantPropos, programId],
    });
  }

  async updateMacroBudget(
    programId: string,
    macroBudget: MacroBudget,
  ): Promise<void> {
    const db = await getReadyClient();
    await db.execute({
      sql: "UPDATE programs SET macro_budget = ? WHERE id = ?",
      args: [JSON.stringify(macroBudget), programId],
    });
  }

  async setPinnedCitizenBudget(programId: string, budgetId: string | null): Promise<void> {
    const db = await getReadyClient();
    await db.execute({
      sql: "UPDATE programs SET pinned_citizen_budget_id = ? WHERE id = ?",
      args: [budgetId, programId],
    });
  }

  async createCitizenBudget(data: {
    id: string;
    programId: string;
    programSlug: string;
    ownerId: string;
    title: string;
    description?: string;
  }): Promise<CitizenBudget> {
    const db = await getReadyClient();
    const createdAt = new Date().toISOString();
    await db.batch([
      {
        sql: `INSERT INTO citizen_budgets (id, program_id, program_slug, owner_id, title, description, overrides, created_at)
              VALUES (?, ?, ?, ?, ?, ?, '{}', ?)`,
        args: [data.id, data.programId, data.programSlug, data.ownerId, data.title, data.description ?? null, createdAt],
      },
      {
        sql: "INSERT INTO citizen_budget_members (citizen_budget_id, user_id, role) VALUES (?, ?, 'proprietaire')",
        args: [data.id, data.ownerId],
      },
    ], "write");
    return { ...data, overrides: {}, createdAt };
  }

  async getCitizenBudget(id: string): Promise<CitizenBudget | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({ sql: "SELECT * FROM citizen_budgets WHERE id = ? LIMIT 1", args: [id] });
    return rows[0] ? mapCitizenBudget(rows[0]) : null;
  }

  async listCitizenBudgets(programId: string): Promise<CitizenBudget[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM citizen_budgets WHERE program_id = ? ORDER BY created_at DESC",
      args: [programId],
    });
    return rows.map(mapCitizenBudget);
  }

  async updateCitizenBudget(
    id: string,
    patch: { title?: string; description?: string; macro?: MacroBudget | null; overrides?: Record<string, CitizenMeasureOverride> },
  ): Promise<void> {
    const db = await getReadyClient();
    const current = await this.getCitizenBudget(id);
    if (!current) return;
    await db.execute({
      sql: "UPDATE citizen_budgets SET title = ?, description = ?, macro = ?, overrides = ? WHERE id = ?",
      args: [
        patch.title ?? current.title,
        patch.description ?? current.description ?? null,
        "macro" in patch ? (patch.macro ? JSON.stringify(patch.macro) : null) : (current.macro ? JSON.stringify(current.macro) : null),
        JSON.stringify(patch.overrides ?? current.overrides),
        id,
      ],
    });
  }

  async deleteCitizenBudget(id: string): Promise<void> {
    const db = await getReadyClient();
    await db.batch([
      { sql: "DELETE FROM citizen_budget_members WHERE citizen_budget_id = ?", args: [id] },
      { sql: "DELETE FROM citizen_budgets WHERE id = ?", args: [id] },
    ], "write");
  }

  async getCitizenBudgetRole(budgetId: string, userId: string): Promise<CitizenBudgetRole | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT role FROM citizen_budget_members WHERE citizen_budget_id = ? AND user_id = ? LIMIT 1",
      args: [budgetId, userId],
    });
    return rows[0] ? (str(rows[0].role) as CitizenBudgetRole) : null;
  }

  async listCitizenBudgetMembers(budgetId: string): Promise<{ userId: string; role: CitizenBudgetRole }[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT user_id, role FROM citizen_budget_members WHERE citizen_budget_id = ?",
      args: [budgetId],
    });
    return rows.map((r) => ({ userId: str(r.user_id), role: str(r.role) as CitizenBudgetRole }));
  }

  async addCitizenBudgetMember(budgetId: string, userId: string, role: CitizenBudgetRole): Promise<void> {
    const db = await getReadyClient();
    await db.execute({
      sql: "INSERT OR IGNORE INTO citizen_budget_members (citizen_budget_id, user_id, role) VALUES (?, ?, ?)",
      args: [budgetId, userId, role],
    });
  }

  async removeCitizenBudgetMember(budgetId: string, userId: string): Promise<void> {
    const db = await getReadyClient();
    await db.execute({
      sql: "DELETE FROM citizen_budget_members WHERE citizen_budget_id = ? AND user_id = ?",
      args: [budgetId, userId],
    });
  }

  async commitVersion(version: ProgramVersion): Promise<void> {
    const db = await getReadyClient();
    await db.batch([
      {
        sql: `INSERT INTO program_versions
              (id, program_id, version, blocs, avant_propos, macro_budget, message, created_by, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          version.id,
          version.programId,
          version.version,
          JSON.stringify(version.blocs),
          version.avantPropos,
          version.macroBudget ? JSON.stringify(version.macroBudget) : null,
          version.message ?? null,
          version.createdBy,
          version.createdAt,
        ],
      },
      {
        sql: "UPDATE programs SET version = ? WHERE id = ?",
        args: [version.version, version.programId],
      },
    ], "write");
  }

  async listVersions(programId: string): Promise<ProgramVersion[]> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM program_versions WHERE program_id = ? ORDER BY created_at DESC",
      args: [programId],
    });
    return rows.map(mapVersion);
  }

  async listVersionSummaries(programId: string) {
    return (await this.listVersions(programId)).map((v) => ({
      id: v.id,
      programId: v.programId,
      version: v.version,
      isPublished: v.isPublished,
      message: v.message,
      createdBy: v.createdBy,
      createdAt: v.createdAt,
    }));
  }

  async deleteBloc(programId: string, blocId: string): Promise<boolean> {
    const p = await this.getProgramById(programId);
    if (!p) return false;
    const next = p.blocs.filter((b) => b.id !== blocId);
    if (next.length === p.blocs.length) return false;
    await this.replaceBlocs(programId, next);
    return true;
  }

  async deleteChapter(programId: string, chapterId: string): Promise<boolean> {
    const p = await this.getProgramById(programId);
    if (!p) return false;
    let deleted = false;
    const next = p.blocs.map((b) => {
      const chs = b.chapters.filter((c) => c.id !== chapterId);
      if (chs.length < b.chapters.length) deleted = true;
      return { ...b, chapters: chs };
    });
    if (!deleted) return false;
    await this.replaceBlocs(programId, next);
    return true;
  }

  async deleteIntention(programId: string, intentionId: string): Promise<boolean> {
    const p = await this.getProgramById(programId);
    if (!p) return false;
    let deleted = false;
    const next = p.blocs.map((b) => ({
      ...b,
      chapters: b.chapters.map((c) => {
        const ints = c.intentions.filter((i) => i.id !== intentionId);
        if (ints.length < c.intentions.length) deleted = true;
        return { ...c, intentions: ints };
      }),
    }));
    if (!deleted) return false;
    await this.replaceBlocs(programId, next);
    return true;
  }

  async deleteMeasure(programId: string, measureId: string): Promise<boolean> {
    const p = await this.getProgramById(programId);
    if (!p) return false;
    let deleted = false;
    const next = p.blocs.map((b) => ({
      ...b,
      chapters: b.chapters.map((c) => ({
        ...c,
        intentions: c.intentions.map((i) => {
          const ms = i.measures.filter((m) => m.id !== measureId);
          if (ms.length < i.measures.length) deleted = true;
          return {
            ...i,
            keyMeasureId: i.keyMeasureId === measureId ? null : i.keyMeasureId,
            measures: ms,
          };
        }),
      })),
    }));
    if (!deleted) return false;
    await this.replaceBlocs(programId, next);
    return true;
  }

  async batchUpdateMeasures(
    programId: string,
    updates: Array<{ measureId: string; patch: import("../tree-ops").MeasurePatch }>,
  ): Promise<number> {
    let count = 0;
    for (const u of updates) {
      await this.updateMeasure(programId, u.measureId, u.patch);
      count++;
    }
    return count;
  }

  async getVersion(id: string): Promise<ProgramVersion | null> {
    const db = await getReadyClient();
    const { rows } = await db.execute({
      sql: "SELECT * FROM program_versions WHERE id = ? LIMIT 1",
      args: [id],
    });
    return rows[0] ? mapVersion(rows[0]) : null;
  }

  // ── Méthodes Sprint 2 (PostgreSQL requis ; stubs explicites sur SQLite legacy) ──
  async updateProgramGovernance() {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async createOrganization(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async getOrganizationBySlug() {
    return null;
  }
  async getOrganizationById() {
    return null;
  }
  async listUserOrganizations() {
    return [];
  }
  async listOrganizationMembers() {
    return [];
  }
  async listOrganizationPrograms() {
    return [];
  }
  async getOrganizationRole() {
    return null;
  }
  async listBlocReferents() {
    return {};
  }
  async setBlocReferents() {}
  async getUserScopedBlocIds() {
    return [];
  }
  async createInvitationLink(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async getInvitationLinkByCode() {
    return null;
  }
  async listProgramInvitationLinks() {
    return [];
  }
  async revokeInvitationLink() {}
  async redeemInvitationLink() {
    return { ok: false as const, error: "PostgreSQL requis pour les liens d'invitation." };
  }
  async listThreads() {
    return [];
  }
  async countThreadsByTarget() {
    return {};
  }
  async getThread() {
    return null;
  }
  async createThread(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async updateThread() {}
  async listComments() {
    return [];
  }
  async createComment(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async moderateComment() {}
  async createNotification() {}
  async listNotifications() {
    return [];
  }
  async countUnreadNotifications() {
    return 0;
  }
  async markNotificationRead() {}
  async markAllNotificationsRead() {}
  async addMeasureRelation(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async removeMeasureRelation() {}
  async publishVersion(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async generatePreviewToken(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async revokePreviewToken() {}
  async verifyPreviewToken() {
    return false;
  }
  async toggleStar(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async listUserStarredIds() {
    return [];
  }
  async forkProgram(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async savePremiersJours(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async listAttestations() {
    return [];
  }
  async upsertAttestation(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async deleteAttestation() {}
  async createApiToken(): Promise<never> {
    throw new Error("Fonctionnalité réservée au driver PostgreSQL/Prisma.");
  }
  async listApiTokens() {
    return [];
  }
  async resolveApiTokenUser() {
    return null;
  }
  async revokeApiToken() {}
}

function mapCitizenBudget(r: Row): CitizenBudget {
  return {
    id: str(r.id),
    programId: str(r.program_id),
    programSlug: str(r.program_slug),
    ownerId: str(r.owner_id),
    title: str(r.title),
    description: r.description ? str(r.description) : undefined,
    macro: r.macro ? (JSON.parse(str(r.macro)) as MacroBudget) : undefined,
    overrides: JSON.parse(str(r.overrides)) as Record<string, CitizenMeasureOverride>,
    createdAt: str(r.created_at),
  };
}
