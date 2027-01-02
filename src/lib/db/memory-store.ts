import type {
  AttestationAspect,
  AttestationRecord,
  AttestationStance,
  AttestationTargetType,
  CitizenBudget,
  CitizenBudgetRole,
  CitizenMeasureOverride,
  Costing,
  Evaluation,
  InvitationLink,
  MacroBudget,
  NotificationItem,
  NotificationType,
  Organization,
  OrganizationMember,
  OrganizationRole,
  PremiersJoursItem,
  PremiersJoursPhase,
  Program,
  ProgramGovernance,
  ProgramVersion,
  Proposition,
  PropositionState,
  PropositionVote,
  Simulation,
  Source,
  Thread,
  ThreadComment,
  ThreadScope,
  ThreadStatus,
  ThreadTargetType,
  User,
  VoteValue,
} from "@/types";
import { ROLE_RANK } from "@/lib/permissions";
import { cloneBloc } from "@/lib/fork";
import {
  createRawPreviewToken,
  hashPreviewToken,
  verifyPreviewTokenHash,
} from "@/lib/preview-token";
import type { MeasureRelationItem, MeasureRelationType } from "@/lib/chiffrage/v2/types";
import type { DataStore, OAuthUserInput } from "./types";
import type {
  Bloc,
  Chapter,
  Intention,
  Measure,
  Membership,
  Role,
  Visibility,
} from "@/types";

// Simulations citoyennes en mémoire (démarrent vides en dev — normal).
const CITIZEN_BUDGETS: CitizenBudget[] = [];
const CITIZEN_BUDGET_MEMBERS: { citizenBudgetId: string; userId: string; role: CitizenBudgetRole }[] = [];
const PROGRAM_VERSIONS: ProgramVersion[] = [];
const PROPOSITION_VOTES: PropositionVote[] = [];
const ORGANIZATIONS: Organization[] = [];
const VERIFICATION_TOKENS: { identifier: string; tokenHash: string; expires: Date }[] = [];
const API_TOKENS: {
  id: string;
  userId: string;
  name: string;
  prefix: string;
  tokenHash: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}[] = [];
const ORGANIZATION_MEMBERS: OrganizationMember[] = [];
const BLOC_REFERENTS: { blocId: string; userId: string }[] = [];
const INVITATION_LINKS: InvitationLink[] = [];
const THREADS: Thread[] = [];
const COMMENTS: ThreadComment[] = [];
const NOTIFICATIONS: NotificationItem[] = [];
const PREVIEW_TOKENS = new Map<string, { hash: string; expiresAt: string }>();
const STARS: { userId: string; targetType: "program" | "measure"; targetId: string }[] = [];
const ATTESTATIONS: AttestationRecord[] = [];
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
} from "./tree-ops";
import {
  COSTINGS,
  EVALUATIONS,
  MEMBERSHIPS,
  PROGRAMS,
  PROPOSITIONS,
  SIMULATIONS,
  USERS,
} from "./seed";

// Implémentation en mémoire du DataStore (données factices).
// Satisfait exactement le contrat de l'interface : un adaptateur Neon/D1 ultérieur
// se substituera ici sans toucher au reste de l'application.
export class MemoryStore implements DataStore {
  async ping(): Promise<boolean> {
    return true;
  }

  async listPrograms(): Promise<Program[]> {
    return PROGRAMS;
  }

  async listPublicPrograms(): Promise<Program[]> {
    return PROGRAMS.filter((p) => p.visibility === "public");
  }

  async listPublicProgramSlugs(): Promise<Array<{ slug: string; updatedAt?: string }>> {
    return PROGRAMS.filter((p) => p.visibility === "public").map((p) => ({
      slug: p.slug,
    }));
  }

  async listUserPrograms(userId: string): Promise<Array<{ program: Program; role: Role }>> {
    const out: Array<{ program: Program; role: Role }> = [];
    for (const p of PROGRAMS) {
      const m = MEMBERSHIPS.find((x) => x.programId === p.id && x.userId === userId);
      const role = m?.role ?? (p.ownerId === userId ? "proprietaire" : null);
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
    return PROGRAMS.find((p) => p.slug === slug) ?? null;
  }

  async getProgramById(id: string): Promise<Program | null> {
    return PROGRAMS.find((p) => p.id === id) ?? null;
  }

  async createProgram(program: Program, ownerId: string): Promise<void> {
    PROGRAMS.push({ ...program, ownerId });
    MEMBERSHIPS.push({ programId: program.id, userId: ownerId, role: "proprietaire" });
  }

  async updateProgram(
    programId: string,
    patch: {
      title?: string;
      resume?: string;
      visibility?: Visibility;
      organizationId?: string | null;
    },
  ): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (!program) return;
    if (patch.title !== undefined) program.title = patch.title;
    if (patch.resume !== undefined) program.resume = patch.resume;
    if (patch.visibility !== undefined) program.visibility = patch.visibility;
    if (patch.organizationId !== undefined) {
      program.organizationId = patch.organizationId ?? undefined;
    }
  }

  async updateProgramGovernance(
    programId: string,
    governance: ProgramGovernance,
  ): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.governance = governance;
  }

  async deleteProgram(programId: string): Promise<void> {
    // Suppression en place dans les tableaux du seed (source de vérité en mémoire).
    const purge = <T>(arr: T[], keep: (x: T) => boolean) => {
      for (let i = arr.length - 1; i >= 0; i--) if (!keep(arr[i])) arr.splice(i, 1);
    };
    purge(PROGRAMS, (p) => p.id !== programId);
    purge(MEMBERSHIPS, (m) => m.programId !== programId);
    purge(COSTINGS, (c) => c.programId !== programId);
    purge(SIMULATIONS, (s) => s.programId !== programId);
    purge(EVALUATIONS, (e) => e.programId !== programId);
    purge(PROPOSITIONS, (p) => p.programId !== programId);
    const propIds = PROPOSITIONS.filter((p) => p.programId === programId).map((p) => p.id);
    purge(PROPOSITION_VOTES, (v) => !propIds.includes(v.propositionId));
    purge(PROGRAM_VERSIONS, (v) => v.programId !== programId);
    const cbIds = CITIZEN_BUDGETS.filter((b) => b.programId === programId).map((b) => b.id);
    purge(CITIZEN_BUDGETS, (b) => b.programId !== programId);
    purge(CITIZEN_BUDGET_MEMBERS, (m) => !cbIds.includes(m.citizenBudgetId));
  }

  async getUser(id: string): Promise<User | null> {
    return USERS.find((u) => u.id === id) ?? null;
  }

  async getUserByEmail(email: string): Promise<User | null> {
    const norm = email.trim().toLowerCase();
    return USERS.find((u) => u.email?.toLowerCase() === norm) ?? null;
  }

  async updateUserName(userId: string, name: string): Promise<User | null> {
    const u = USERS.find((x) => x.id === userId);
    if (!u) return null;
    u.name = name;
    return u;
  }

  async deleteUserAccount(userId: string): Promise<{ mode: "deleted" | "anonymized" }> {
    const idx = USERS.findIndex((x) => x.id === userId);
    if (idx < 0) return { mode: "deleted" };
    // Supprime les brouillons privés possédés par l'utilisateur
    for (let i = PROGRAMS.length - 1; i >= 0; i--) {
      if (PROGRAMS[i].ownerId === userId && PROGRAMS[i].visibility === "prive") {
        PROGRAMS.splice(i, 1);
      }
    }
    for (let i = MEMBERSHIPS.length - 1; i >= 0; i--) {
      if (MEMBERSHIPS[i].userId === userId) MEMBERSHIPS.splice(i, 1);
    }
    for (let i = API_TOKENS.length - 1; i >= 0; i--) {
      if (API_TOKENS[i].userId === userId) API_TOKENS.splice(i, 1);
    }
    USERS[idx] = {
      ...USERS[idx],
      name: "Compte supprimé",
      email: `deleted-${userId}@anonymized.invalid`,
      verified: false,
      badge: "anonyme",
    };
    return { mode: "anonymized" };
  }

  async upsertOAuthUser(input: OAuthUserInput): Promise<User> {
    const norm = input.email.trim().toLowerCase();
    const existing = USERS.find((u) => u.email?.toLowerCase() === norm);
    if (existing) return existing;
    const created: User = {
      id: `u-${crypto.randomUUID().slice(0, 8)}`,
      name: input.name || norm.split("@")[0] || "Utilisateur",
      email: norm,
      badge: "anonyme",
      verified: false,
    };
    USERS.push(created);
    return created;
  }

  async upsertEmailUser(email: string, name?: string): Promise<User> {
    const norm = email.trim().toLowerCase();
    const existing = USERS.find((u) => u.email?.toLowerCase() === norm);
    if (existing) return existing;
    const created: User = {
      id: `u-${crypto.randomUUID().slice(0, 8)}`,
      name: name?.trim() || norm.split("@")[0] || "Utilisateur",
      email: norm,
      badge: "anonyme",
      verified: false,
    };
    USERS.push(created);
    return created;
  }

  async createVerificationToken(
    identifier: string,
    tokenHash: string,
    expires: Date,
  ): Promise<void> {
    const norm = identifier.trim().toLowerCase();
    for (let i = VERIFICATION_TOKENS.length - 1; i >= 0; i--) {
      if (
        VERIFICATION_TOKENS[i].identifier === norm ||
        VERIFICATION_TOKENS[i].expires.getTime() < Date.now()
      ) {
        VERIFICATION_TOKENS.splice(i, 1);
      }
    }
    VERIFICATION_TOKENS.push({ identifier: norm, tokenHash, expires });
  }

  async consumeVerificationToken(
    identifier: string,
    tokenHash: string,
  ): Promise<boolean> {
    const norm = identifier.trim().toLowerCase();
    const idx = VERIFICATION_TOKENS.findIndex(
      (t) =>
        t.identifier === norm &&
        t.tokenHash === tokenHash &&
        t.expires.getTime() > Date.now(),
    );
    if (idx === -1) return false;
    VERIFICATION_TOKENS.splice(idx, 1);
    return true;
  }

  async listUsers(): Promise<User[]> {
    return USERS;
  }

  async getRole(programId: string, userId: string): Promise<Role | null> {
    return (
      MEMBERSHIPS.find((m) => m.programId === programId && m.userId === userId)
        ?.role ?? null
    );
  }

  async listMemberships(programId: string): Promise<Membership[]> {
    return MEMBERSHIPS.filter((m) => m.programId === programId);
  }

  async listCostings(programId: string, kind: Costing["kind"]): Promise<Costing[]> {
    return COSTINGS.filter((c) => c.programId === programId && c.kind === kind);
  }

  async getOfficialCosting(
    programId: string,
    kind: Costing["kind"],
  ): Promise<Costing | null> {
    return (
      COSTINGS.find(
        (c) => c.programId === programId && c.kind === kind && c.isOfficial,
      ) ?? null
    );
  }

  async listSimulations(
    programId: string,
    kind: Simulation["kind"],
  ): Promise<Simulation[]> {
    return SIMULATIONS.filter((s) => s.programId === programId && s.kind === kind);
  }

  async listEvaluations(
    programId: string,
    kind: Evaluation["kind"],
  ): Promise<Evaluation[]> {
    return EVALUATIONS.filter((e) => e.programId === programId && e.kind === kind);
  }

  async listPropositions(programId: string): Promise<Proposition[]> {
    return PROPOSITIONS.filter((p) => p.programId === programId);
  }

  async getProposition(id: string): Promise<Proposition | null> {
    return PROPOSITIONS.find((p) => p.id === id) ?? null;
  }

  async createProposition(
    proposition: Omit<Proposition, "number">,
  ): Promise<Proposition> {
    const number = Math.max(0, ...PROPOSITIONS.map((p) => p.number)) + 1;
    const full: Proposition = { ...proposition, number };
    PROPOSITIONS.push(full);
    return full;
  }

  async updatePropositionState(id: string, state: PropositionState): Promise<void> {
    const p = PROPOSITIONS.find((x) => x.id === id);
    if (p) p.state = state;
  }

  async tryTransitionPropositionState(
    id: string,
    allowedFrom: PropositionState[],
    to: PropositionState,
  ): Promise<boolean> {
    const p = PROPOSITIONS.find((x) => x.id === id);
    if (!p || !allowedFrom.includes(p.state)) return false;
    p.state = to;
    return true;
  }

  async castVote(propositionId: string, userId: string, vote: VoteValue): Promise<void> {
    const existing = PROPOSITION_VOTES.find(
      (v) => v.propositionId === propositionId && v.userId === userId,
    );
    if (existing) {
      existing.vote = vote;
    } else {
      PROPOSITION_VOTES.push({ propositionId, userId, vote });
    }
  }

  async listVotes(propositionId: string): Promise<PropositionVote[]> {
    return PROPOSITION_VOTES.filter((v) => v.propositionId === propositionId);
  }

  async getUserVote(propositionId: string, userId: string): Promise<VoteValue | null> {
    return (
      PROPOSITION_VOTES.find(
        (v) => v.propositionId === propositionId && v.userId === userId,
      )?.vote ?? null
    );
  }

  async ensureMembership(programId: string, userId: string, role: Role): Promise<void> {
    const exists = MEMBERSHIPS.some(
      (m) => m.programId === programId && m.userId === userId,
    );
    if (!exists) MEMBERSHIPS.push({ programId, userId, role });
  }

  async setMemberRole(programId: string, userId: string, role: Role): Promise<void> {
    const existing = MEMBERSHIPS.find(
      (m) => m.programId === programId && m.userId === userId,
    );
    if (existing) {
      existing.role = role;
    } else {
      MEMBERSHIPS.push({ programId, userId, role });
    }
  }

  async removeMember(programId: string, userId: string): Promise<void> {
    const idx = MEMBERSHIPS.findIndex(
      (m) => m.programId === programId && m.userId === userId,
    );
    if (idx !== -1) MEMBERSHIPS.splice(idx, 1);
  }

  async updateMeasure(
    programId: string,
    measureId: string,
    patch: MeasurePatch,
  ): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.blocs = applyMeasurePatch(program.blocs, measureId, patch);
  }

  async updateIntention(
    programId: string,
    intentionId: string,
    patch: IntentionPatch,
  ): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program)
      program.blocs = applyIntentionPatch(program.blocs, intentionId, patch);
  }

  async updateBloc(programId: string, blocId: string, patch: BlocPatch): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.blocs = applyBlocPatch(program.blocs, blocId, patch);
  }

  async updateChapter(
    programId: string,
    chapterId: string,
    patch: ChapterPatch,
  ): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.blocs = applyChapterPatch(program.blocs, chapterId, patch);
  }

  async addBloc(programId: string, bloc: Bloc): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.blocs = insertBloc(program.blocs, bloc);
  }

  async addChapter(programId: string, blocId: string, chapter: Chapter): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.blocs = addChapterTree(program.blocs, blocId, chapter);
  }

  async addIntention(
    programId: string,
    chapterId: string,
    intention: Intention,
  ): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program)
      program.blocs = addIntentionTree(program.blocs, chapterId, intention);
  }

  async addMeasure(
    programId: string,
    intentionId: string,
    measure: Measure,
  ): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.blocs = addMeasureTree(program.blocs, intentionId, measure);
  }

  async replaceBlocs(programId: string, blocs: Bloc[]): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.blocs = blocs;
  }

  async updateAvantPropos(programId: string, avantPropos: string): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.avantPropos = avantPropos;
  }

  async updateMacroBudget(
    programId: string,
    macroBudget: MacroBudget,
  ): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.macroBudget = macroBudget;
  }

  async setPinnedCitizenBudget(programId: string, budgetId: string | null): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (program) program.pinnedCitizenBudgetId = budgetId ?? undefined;
  }

  async createCitizenBudget(data: {
    id: string;
    programId: string;
    programSlug: string;
    ownerId: string;
    title: string;
    description?: string;
  }): Promise<CitizenBudget> {
    const budget: CitizenBudget = { ...data, overrides: {}, createdAt: new Date().toISOString() };
    CITIZEN_BUDGETS.push(budget);
    CITIZEN_BUDGET_MEMBERS.push({ citizenBudgetId: budget.id, userId: data.ownerId, role: "proprietaire" });
    return budget;
  }

  async getCitizenBudget(id: string): Promise<CitizenBudget | null> {
    return CITIZEN_BUDGETS.find((b) => b.id === id) ?? null;
  }

  async listCitizenBudgets(programId: string): Promise<CitizenBudget[]> {
    return CITIZEN_BUDGETS.filter((b) => b.programId === programId);
  }

  async updateCitizenBudget(
    id: string,
    patch: { title?: string; description?: string; macro?: MacroBudget | null; overrides?: Record<string, CitizenMeasureOverride> },
  ): Promise<void> {
    const b = CITIZEN_BUDGETS.find((x) => x.id === id);
    if (!b) return;
    if (patch.title !== undefined) b.title = patch.title;
    if (patch.description !== undefined) b.description = patch.description;
    if ("macro" in patch) b.macro = patch.macro ?? undefined;
    if (patch.overrides !== undefined) b.overrides = patch.overrides;
  }

  async deleteCitizenBudget(id: string): Promise<void> {
    for (let i = CITIZEN_BUDGETS.length - 1; i >= 0; i--) {
      if (CITIZEN_BUDGETS[i].id === id) CITIZEN_BUDGETS.splice(i, 1);
    }
    for (let i = CITIZEN_BUDGET_MEMBERS.length - 1; i >= 0; i--) {
      if (CITIZEN_BUDGET_MEMBERS[i].citizenBudgetId === id) CITIZEN_BUDGET_MEMBERS.splice(i, 1);
    }
  }

  async getCitizenBudgetRole(budgetId: string, userId: string): Promise<CitizenBudgetRole | null> {
    return CITIZEN_BUDGET_MEMBERS.find((m) => m.citizenBudgetId === budgetId && m.userId === userId)?.role ?? null;
  }

  async listCitizenBudgetMembers(budgetId: string): Promise<{ userId: string; role: CitizenBudgetRole }[]> {
    return CITIZEN_BUDGET_MEMBERS.filter((m) => m.citizenBudgetId === budgetId)
      .map((m) => ({ userId: m.userId, role: m.role }));
  }

  async addCitizenBudgetMember(budgetId: string, userId: string, role: CitizenBudgetRole): Promise<void> {
    const exists = CITIZEN_BUDGET_MEMBERS.some((m) => m.citizenBudgetId === budgetId && m.userId === userId);
    if (!exists) CITIZEN_BUDGET_MEMBERS.push({ citizenBudgetId: budgetId, userId, role });
  }

  async removeCitizenBudgetMember(budgetId: string, userId: string): Promise<void> {
    for (let i = CITIZEN_BUDGET_MEMBERS.length - 1; i >= 0; i--) {
      if (CITIZEN_BUDGET_MEMBERS[i].citizenBudgetId === budgetId && CITIZEN_BUDGET_MEMBERS[i].userId === userId) {
        CITIZEN_BUDGET_MEMBERS.splice(i, 1);
      }
    }
  }

  async commitVersion(version: ProgramVersion): Promise<void> {
    PROGRAM_VERSIONS.push(version);
    // Update programs.version
    const prog = PROGRAMS.find(p => p.id === version.programId);
    if (prog) prog.version = version.version;
  }

  async listVersions(programId: string): Promise<ProgramVersion[]> {
    return [...PROGRAM_VERSIONS.filter(v => v.programId === programId)]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
    const p = PROGRAMS.find((x) => x.id === programId);
    if (!p) return false;
    const before = p.blocs.length;
    p.blocs = p.blocs.filter((b) => b.id !== blocId);
    return p.blocs.length < before;
  }

  async deleteChapter(programId: string, chapterId: string): Promise<boolean> {
    const p = PROGRAMS.find((x) => x.id === programId);
    if (!p) return false;
    let deleted = false;
    p.blocs = p.blocs.map((b) => {
      const next = b.chapters.filter((c) => c.id !== chapterId);
      if (next.length < b.chapters.length) deleted = true;
      return { ...b, chapters: next };
    });
    return deleted;
  }

  async deleteIntention(programId: string, intentionId: string): Promise<boolean> {
    const p = PROGRAMS.find((x) => x.id === programId);
    if (!p) return false;
    let deleted = false;
    p.blocs = p.blocs.map((b) => ({
      ...b,
      chapters: b.chapters.map((c) => {
        const next = c.intentions.filter((i) => i.id !== intentionId);
        if (next.length < c.intentions.length) deleted = true;
        return { ...c, intentions: next };
      }),
    }));
    return deleted;
  }

  async deleteMeasure(programId: string, measureId: string): Promise<boolean> {
    const p = PROGRAMS.find((x) => x.id === programId);
    if (!p) return false;
    let deleted = false;
    p.blocs = p.blocs.map((b) => ({
      ...b,
      chapters: b.chapters.map((c) => ({
        ...c,
        intentions: c.intentions.map((i) => {
          const next = i.measures.filter((m) => m.id !== measureId);
          if (next.length < i.measures.length) deleted = true;
          return {
            ...i,
            keyMeasureId: i.keyMeasureId === measureId ? null : i.keyMeasureId,
            measures: next,
          };
        }),
      })),
    }));
    return deleted;
  }

  async batchUpdateMeasures(
    programId: string,
    updates: Array<{ measureId: string; patch: import("./tree-ops").MeasurePatch }>,
  ): Promise<number> {
    let count = 0;
    for (const u of updates) {
      await this.updateMeasure(programId, u.measureId, u.patch);
      count++;
    }
    return count;
  }

  async getVersion(id: string): Promise<ProgramVersion | null> {
    return PROGRAM_VERSIONS.find((v) => v.id === id) ?? null;
  }

  // ── Sprint 2 (in-memory) ──────────────────────────────────────────────────

  async createOrganization(input: {
    name: string;
    slug: string;
    description?: string;
    websiteUrl?: string;
    adminUserId: string;
  }): Promise<Organization> {
    const org: Organization = {
      id: `org-${crypto.randomUUID().slice(0, 8)}`,
      slug: input.slug,
      name: input.name,
      ...(input.description ? { description: input.description } : {}),
      ...(input.websiteUrl ? { websiteUrl: input.websiteUrl } : {}),
      verified: false,
      createdAt: new Date().toISOString(),
    };
    ORGANIZATIONS.push(org);
    ORGANIZATION_MEMBERS.push({
      organizationId: org.id,
      userId: input.adminUserId,
      role: "admin",
      joinedAt: org.createdAt,
    });
    return org;
  }

  async getOrganizationBySlug(slug: string): Promise<Organization | null> {
    return ORGANIZATIONS.find((o) => o.slug === slug) ?? null;
  }

  async getOrganizationById(id: string): Promise<Organization | null> {
    return ORGANIZATIONS.find((o) => o.id === id) ?? null;
  }

  async listUserOrganizations(
    userId: string,
  ): Promise<(Organization & { myRole: OrganizationRole })[]> {
    return ORGANIZATION_MEMBERS.filter((m) => m.userId === userId)
      .map((m) => {
        const o = ORGANIZATIONS.find((x) => x.id === m.organizationId);
        return o ? { ...o, myRole: m.role } : null;
      })
      .filter((x): x is Organization & { myRole: OrganizationRole } => x !== null);
  }

  async listOrganizationMembers(organizationId: string): Promise<OrganizationMember[]> {
    return ORGANIZATION_MEMBERS.filter((m) => m.organizationId === organizationId);
  }

  async listOrganizationPrograms(
    organizationId: string,
    includePrivate: boolean,
  ): Promise<Program[]> {
    return PROGRAMS.filter(
      (p) => p.organizationId === organizationId && (includePrivate || p.visibility === "public"),
    );
  }

  async getOrganizationRole(
    organizationId: string,
    userId: string,
  ): Promise<OrganizationRole | null> {
    return (
      ORGANIZATION_MEMBERS.find(
        (m) => m.organizationId === organizationId && m.userId === userId,
      )?.role ?? null
    );
  }

  async listBlocReferents(programId: string): Promise<Record<string, string[]>> {
    const p = PROGRAMS.find((x) => x.id === programId);
    if (!p) return {};
    const blocIds = new Set(p.blocs.map((b) => b.id));
    const out: Record<string, string[]> = {};
    for (const r of BLOC_REFERENTS) {
      if (!blocIds.has(r.blocId)) continue;
      if (!out[r.blocId]) out[r.blocId] = [];
      out[r.blocId].push(r.userId);
    }
    return out;
  }

  async setBlocReferents(blocId: string, userIds: string[]): Promise<void> {
    for (let i = BLOC_REFERENTS.length - 1; i >= 0; i--) {
      if (BLOC_REFERENTS[i].blocId === blocId) BLOC_REFERENTS.splice(i, 1);
    }
    for (const u of new Set(userIds)) {
      BLOC_REFERENTS.push({ blocId, userId: u });
    }
  }

  async getUserScopedBlocIds(programId: string, userId: string): Promise<string[]> {
    const p = PROGRAMS.find((x) => x.id === programId);
    if (!p) return [];
    const blocIds = new Set(p.blocs.map((b) => b.id));
    return BLOC_REFERENTS.filter((r) => r.userId === userId && blocIds.has(r.blocId)).map(
      (r) => r.blocId,
    );
  }

  async createInvitationLink(input: {
    programId: string;
    role: Role;
    scopedBlocIds: string[];
    createdById: string;
    expiresAt: Date;
    maxUses?: number | null;
  }): Promise<InvitationLink> {
    const link: InvitationLink = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      code: crypto.randomUUID().replace(/-/g, ""),
      scope: "program",
      programId: input.programId,
      programRole: input.role,
      scopedBlocIds: input.role === "referent" ? input.scopedBlocIds : [],
      createdById: input.createdById,
      expiresAt: input.expiresAt.toISOString(),
      maxUses: input.maxUses ?? null,
      useCount: 0,
      revokedAt: null,
      createdAt: new Date().toISOString(),
    };
    INVITATION_LINKS.push(link);
    return link;
  }

  async getInvitationLinkByCode(code: string): Promise<InvitationLink | null> {
    return INVITATION_LINKS.find((l) => l.code === code) ?? null;
  }

  async listProgramInvitationLinks(programId: string): Promise<InvitationLink[]> {
    return INVITATION_LINKS.filter((l) => l.programId === programId);
  }

  async revokeInvitationLink(id: string, programId: string): Promise<void> {
    const l = INVITATION_LINKS.find((x) => x.id === id && x.programId === programId);
    if (l) l.revokedAt = new Date().toISOString();
  }

  async redeemInvitationLink(
    code: string,
    userId: string,
  ): Promise<
    { ok: true; programId: string; programSlug: string } | { ok: false; error: string }
  > {
    const link = INVITATION_LINKS.find((l) => l.code === code);
    if (!link || !link.programId) return { ok: false, error: "Lien introuvable." };
    if (link.revokedAt) return { ok: false, error: "Lien révoqué." };
    if (new Date(link.expiresAt).getTime() < Date.now()) {
      return { ok: false, error: "Lien expiré." };
    }
    if (link.maxUses != null && link.useCount >= link.maxUses) {
      return { ok: false, error: "Quota atteint." };
    }
    const prog = PROGRAMS.find((p) => p.id === link.programId);
    if (!prog) return { ok: false, error: "Programme introuvable." };
    const granted = link.programRole ?? "contributeur";
    const existing = MEMBERSHIPS.find(
      (m) => m.programId === prog.id && m.userId === userId,
    );
    if (!existing) {
      MEMBERSHIPS.push({ programId: prog.id, userId, role: granted });
    } else if (ROLE_RANK[granted] < ROLE_RANK[existing.role]) {
      existing.role = granted;
    }
    if (granted === "referent") {
      for (const bid of link.scopedBlocIds) {
        if (!BLOC_REFERENTS.some((r) => r.blocId === bid && r.userId === userId)) {
          BLOC_REFERENTS.push({ blocId: bid, userId });
        }
      }
    }
    link.useCount++;
    return { ok: true, programId: prog.id, programSlug: prog.slug };
  }

  async listThreads(
    programId: string,
    opts: { includeInternal: boolean; targetType?: ThreadTargetType; targetId?: string },
  ): Promise<Thread[]> {
    return THREADS.filter(
      (t) =>
        t.programId === programId &&
        (opts.includeInternal || t.scope === "public") &&
        (!opts.targetType || t.targetType === opts.targetType) &&
        (!opts.targetId || t.targetId === opts.targetId),
    ).map((t) => ({
      ...t,
      commentCount: COMMENTS.filter((c) => c.threadId === t.id).length,
    }));
  }

  async countThreadsByTarget(
    programId: string,
    includeInternal: boolean,
  ): Promise<Record<string, number>> {
    const out: Record<string, number> = {};
    for (const t of THREADS) {
      if (t.programId !== programId || !t.targetId) continue;
      if (!includeInternal && t.scope !== "public") continue;
      out[t.targetId] = (out[t.targetId] ?? 0) + 1;
    }
    return out;
  }

  async getThread(id: string): Promise<Thread | null> {
    const t = THREADS.find((x) => x.id === id);
    if (!t) return null;
    return { ...t, commentCount: COMMENTS.filter((c) => c.threadId === t.id).length };
  }

  async createThread(input: {
    programId: string;
    authorId: string;
    title: string;
    body: string;
    scope: ThreadScope;
    targetType?: ThreadTargetType | null;
    targetId?: string | null;
  }): Promise<Thread> {
    const now = new Date().toISOString();
    const t: Thread = {
      id: `th-${crypto.randomUUID().slice(0, 8)}`,
      programId: input.programId,
      authorId: input.authorId,
      title: input.title,
      body: input.body,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      scope: input.scope,
      status: "ouvert",
      pinned: false,
      commentCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    THREADS.push(t);
    return t;
  }

  async updateThread(
    id: string,
    patch: {
      status?: ThreadStatus;
      pinned?: boolean;
      resolvedById?: string | null;
      convertedPropositionId?: string | null;
    },
  ): Promise<void> {
    const t = THREADS.find((x) => x.id === id);
    if (!t) return;
    if (patch.status !== undefined) t.status = patch.status;
    if (patch.pinned !== undefined) t.pinned = patch.pinned;
    if (patch.resolvedById !== undefined) t.resolvedById = patch.resolvedById;
    if (patch.convertedPropositionId !== undefined) {
      t.convertedPropositionId = patch.convertedPropositionId;
    }
    t.updatedAt = new Date().toISOString();
  }

  async listComments(threadId: string): Promise<ThreadComment[]> {
    return COMMENTS.filter((c) => c.threadId === threadId);
  }

  async createComment(input: {
    threadId: string;
    authorId: string;
    parentId?: string | null;
    body: string;
  }): Promise<ThreadComment> {
    const now = new Date().toISOString();
    const c: ThreadComment = {
      id: `cm-${crypto.randomUUID().slice(0, 8)}`,
      threadId: input.threadId,
      authorId: input.authorId,
      parentId: input.parentId ?? null,
      body: input.body,
      isModerated: false,
      createdAt: now,
      updatedAt: now,
    };
    COMMENTS.push(c);
    return c;
  }

  async moderateComment(
    threadId: string,
    commentId: string,
    isModerated: boolean,
  ): Promise<void> {
    const c = COMMENTS.find((x) => x.id === commentId && x.threadId === threadId);
    if (c) c.isModerated = isModerated;
  }

  async createNotification(input: {
    userId: string;
    actorId?: string | null;
    programId?: string | null;
    type: NotificationType;
    title: string;
    body?: string | null;
    linkUrl?: string | null;
  }): Promise<void> {
    NOTIFICATIONS.unshift({
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      userId: input.userId,
      actorId: input.actorId ?? null,
      programId: input.programId ?? null,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      linkUrl: input.linkUrl ?? null,
      readAt: null,
      createdAt: new Date().toISOString(),
    });
  }

  async listNotifications(userId: string, limit = 40): Promise<NotificationItem[]> {
    return NOTIFICATIONS.filter((n) => n.userId === userId).slice(0, limit);
  }

  async countUnreadNotifications(userId: string): Promise<number> {
    return NOTIFICATIONS.filter((n) => n.userId === userId && !n.readAt).length;
  }

  async markNotificationRead(notificationId: string, userId: string): Promise<void> {
    const n = NOTIFICATIONS.find((x) => x.id === notificationId && x.userId === userId);
    if (n && !n.readAt) n.readAt = new Date().toISOString();
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    const now = new Date().toISOString();
    for (const n of NOTIFICATIONS) {
      if (n.userId === userId && !n.readAt) n.readAt = now;
    }
  }

  async addMeasureRelation(input: {
    programId: string;
    sourceMeasureId: string;
    targetMeasureId: string;
    type: MeasureRelationType;
    note?: string;
  }): Promise<MeasureRelationItem> {
    const item: MeasureRelationItem = {
      id: `rel-${crypto.randomUUID().slice(0, 8)}`,
      sourceMeasureId: input.sourceMeasureId,
      targetMeasureId: input.targetMeasureId,
      type: input.type,
      ...(input.note ? { note: input.note } : {}),
    };
    const prog = PROGRAMS.find((p) => p.id === input.programId);
    if (prog) {
      prog.blocs = applyMeasurePatch(prog.blocs, input.sourceMeasureId, {
        relations: [
          ...(prog.blocs
            .flatMap((b) => b.chapters)
            .flatMap((c) => c.intentions)
            .flatMap((i) => i.measures)
            .find((m) => m.id === input.sourceMeasureId)?.relations ?? []),
          item,
        ],
      });
    }
    return item;
  }

  async removeMeasureRelation(programId: string, relationId: string): Promise<void> {
    const prog = PROGRAMS.find((p) => p.id === programId);
    if (!prog) return;
    for (const b of prog.blocs) {
      for (const c of b.chapters) {
        for (const it of c.intentions) {
          for (const m of it.measures) {
            if (m.relations?.some((r) => r.id === relationId)) {
              m.relations = m.relations.filter((r) => r.id !== relationId);
            }
          }
        }
      }
    }
  }

  async publishVersion(
    programId: string,
    versionId: string,
    makePublic = false,
  ): Promise<void> {
    const ver = PROGRAM_VERSIONS.find((v) => v.id === versionId && v.programId === programId);
    if (!ver) throw new Error("Version introuvable.");
    ver.isPublished = true;
    const prog = PROGRAMS.find((p) => p.id === programId);
    if (prog) {
      prog.publishedVersionId = versionId;
      prog.publishedAt = new Date().toISOString();
      if (makePublic) prog.visibility = "public";
    }
  }

  async generatePreviewToken(
    programId: string,
    ttlHours = 72,
  ): Promise<{ token: string; expiresAt: string }> {
    const token = createRawPreviewToken();
    const expiresAt = new Date(Date.now() + Math.max(1, ttlHours) * 3600 * 1000).toISOString();
    PREVIEW_TOKENS.set(programId, { hash: hashPreviewToken(token), expiresAt });
    const prog = PROGRAMS.find((p) => p.id === programId);
    if (prog) {
      prog.hasActivePreviewToken = true;
      prog.previewTokenExpiresAt = expiresAt;
    }
    return { token, expiresAt };
  }

  async revokePreviewToken(programId: string): Promise<void> {
    PREVIEW_TOKENS.delete(programId);
    const prog = PROGRAMS.find((p) => p.id === programId);
    if (prog) {
      prog.hasActivePreviewToken = false;
      delete prog.previewTokenExpiresAt;
    }
  }

  async verifyPreviewToken(programId: string, rawToken: string): Promise<boolean> {
    const entry = PREVIEW_TOKENS.get(programId);
    if (!entry) return false;
    return verifyPreviewTokenHash(rawToken, entry.hash, entry.expiresAt);
  }

  async toggleStar(
    userId: string,
    targetType: "program" | "measure",
    targetId: string,
  ): Promise<{ starred: boolean; count: number }> {
    const idx = STARS.findIndex(
      (s) => s.userId === userId && s.targetType === targetType && s.targetId === targetId,
    );
    let starred: boolean;
    if (idx >= 0) {
      STARS.splice(idx, 1);
      starred = false;
    } else {
      STARS.push({ userId, targetType, targetId });
      starred = true;
    }
    const delta = starred ? 1 : -1;
    if (targetType === "program") {
      const p = PROGRAMS.find((x) => x.id === targetId);
      if (p) {
        p.stars = Math.max(0, p.stars + delta);
        return { starred, count: p.stars };
      }
    } else {
      for (const p of PROGRAMS) {
        for (const b of p.blocs) {
          for (const c of b.chapters) {
            for (const it of c.intentions) {
              const m = it.measures.find((x) => x.id === targetId);
              if (m) {
                m.stars = Math.max(0, m.stars + delta);
                return { starred, count: m.stars };
              }
            }
          }
        }
      }
    }
    return { starred, count: 0 };
  }

  async listUserStarredIds(
    userId: string,
    targetType: "program" | "measure",
    targetIds: string[],
  ): Promise<string[]> {
    const set = new Set(targetIds);
    return STARS.filter(
      (s) => s.userId === userId && s.targetType === targetType && set.has(s.targetId),
    ).map((s) => s.targetId);
  }

  async forkProgram(
    sourceProgramId: string,
    newOwnerId: string,
    newTitle?: string,
  ): Promise<Program> {
    const src = PROGRAMS.find((p) => p.id === sourceProgramId);
    if (!src) throw new Error("Programme source introuvable.");
    const suffix = crypto.randomUUID().slice(0, 6);
    const forked: Program = {
      id: `prog-${crypto.randomUUID().slice(0, 10)}`,
      slug: `${src.slug}-fork-${suffix}`,
      title: newTitle?.trim() || `${src.title} (fork)`,
      ownerId: newOwnerId,
      visibility: "prive",
      version: "0.1",
      avantPropos: src.avantPropos,
      resume: src.resume,
      stars: 0,
      forks: 0,
      forkedFrom: src.id,
      blocs: src.blocs.map((b) =>
        cloneBloc(b, { slug: src.slug, programTitle: src.title }),
      ),
      ...(src.macroBudget ? { macroBudget: { ...src.macroBudget } } : {}),
    };
    PROGRAMS.push(forked);
    MEMBERSHIPS.push({ programId: forked.id, userId: newOwnerId, role: "proprietaire" });
    src.forks += 1;
    return forked;
  }

  async savePremiersJours(
    programId: string,
    items: { measureId: string; phase: PremiersJoursPhase; vehicule: string }[],
  ): Promise<void> {
    const prog = PROGRAMS.find((p) => p.id === programId);
    if (!prog) return;
    const byId = new Map<string, { title: string; blocTitle: string; isKey: boolean }>();
    for (const b of prog.blocs) {
      for (const c of b.chapters) {
        for (const it of c.intentions) {
          for (const m of it.measures) {
            byId.set(m.id, {
              title: m.title,
              blocTitle: b.title,
              isKey: it.keyMeasureId === m.id,
            });
          }
        }
      }
    }
    const phases: Record<PremiersJoursPhase, PremiersJoursItem[]> = {
      "jour-1": [],
      "semaine-1": [],
      "cent-jours": [],
    };
    for (const item of items) {
      const meta = byId.get(item.measureId);
      if (!meta) continue;
      phases[item.phase].push({
        measureId: item.measureId,
        label: meta.title,
        vehicule: item.vehicule.trim() || "Décret",
        blocLabel: meta.blocTitle,
        ...(meta.isKey ? { isKey: true } : {}),
      });
    }
    prog.premiersJours = { phases };
  }

  async listAttestations(
    programId: string,
    opts?: { targetType?: AttestationTargetType; targetId?: string },
  ): Promise<AttestationRecord[]> {
    return ATTESTATIONS.filter(
      (a) =>
        a.programId === programId &&
        (!opts?.targetType || a.targetType === opts.targetType) &&
        (!opts?.targetId || a.targetId === opts.targetId),
    );
  }

  async upsertAttestation(input: {
    programId: string;
    programVersionId?: string;
    auditorId: string;
    targetType: AttestationTargetType;
    targetId: string;
    aspect: AttestationAspect;
    stance: AttestationStance;
    rationale: string;
    sources?: Source[];
  }): Promise<AttestationRecord> {
    const now = new Date().toISOString();
    const versionId = input.programVersionId ?? "v-mem";
    const auditor = USERS.find((u) => u.id === input.auditorId);
    const existing = ATTESTATIONS.find(
      (a) =>
        a.auditorId === input.auditorId &&
        a.programVersionId === versionId &&
        a.targetType === input.targetType &&
        a.targetId === input.targetId &&
        a.aspect === input.aspect,
    );
    if (existing) {
      existing.stance = input.stance;
      existing.rationale = input.rationale;
      existing.sources = input.sources ?? [];
      existing.updatedAt = now;
      return existing;
    }
    const rec: AttestationRecord = {
      id: `att-${crypto.randomUUID().slice(0, 8)}`,
      programId: input.programId,
      programVersionId: versionId,
      versionLabel: "0.1",
      auditorId: input.auditorId,
      auditorName: auditor?.name ?? input.auditorId,
      auditorBadge: auditor?.badge,
      auditorVerified: auditor?.verified,
      targetType: input.targetType,
      targetId: input.targetId,
      aspect: input.aspect,
      stance: input.stance,
      methodologyVersion: "v2",
      rationale: input.rationale,
      sources: input.sources ?? [],
      createdAt: now,
      updatedAt: now,
    };
    ATTESTATIONS.unshift(rec);
    return rec;
  }

  async deleteAttestation(
    programId: string,
    attestationId: string,
    userId: string,
  ): Promise<void> {
    const idx = ATTESTATIONS.findIndex(
      (a) => a.id === attestationId && a.programId === programId && a.auditorId === userId,
    );
    if (idx >= 0) ATTESTATIONS.splice(idx, 1);
  }

  async createApiToken(input: {
    userId: string;
    name: string;
    prefix: string;
    tokenHash: string;
    expiresAt?: Date | null;
  }) {
    const rec = {
      id: `tok-${crypto.randomUUID().slice(0, 8)}`,
      userId: input.userId,
      name: input.name,
      prefix: input.prefix,
      tokenHash: input.tokenHash,
      lastUsedAt: null,
      expiresAt: input.expiresAt?.toISOString() ?? null,
      revokedAt: null,
      createdAt: new Date().toISOString(),
    };
    API_TOKENS.unshift(rec);
    return {
      id: rec.id,
      userId: rec.userId,
      name: rec.name,
      prefix: rec.prefix,
      lastUsedAt: rec.lastUsedAt,
      expiresAt: rec.expiresAt,
      revokedAt: rec.revokedAt,
      createdAt: rec.createdAt,
    };
  }

  async listApiTokens(userId: string) {
    return API_TOKENS.filter((t) => t.userId === userId).map((t) => ({
      id: t.id,
      userId: t.userId,
      name: t.name,
      prefix: t.prefix,
      lastUsedAt: t.lastUsedAt,
      expiresAt: t.expiresAt,
      revokedAt: t.revokedAt,
      createdAt: t.createdAt,
    }));
  }

  async resolveApiTokenUser(tokenHash: string): Promise<User | null> {
    const found = API_TOKENS.find((t) => t.tokenHash === tokenHash);
    if (!found || found.revokedAt) return null;
    if (found.expiresAt && new Date(found.expiresAt).getTime() <= Date.now()) {
      return null;
    }
    found.lastUsedAt = new Date().toISOString();
    return USERS.find((u) => u.id === found.userId) ?? null;
  }

  async revokeApiToken(tokenId: string, userId: string): Promise<void> {
    const found = API_TOKENS.find((t) => t.id === tokenId && t.userId === userId);
    if (found && !found.revokedAt) {
      found.revokedAt = new Date().toISOString();
    }
  }
}
