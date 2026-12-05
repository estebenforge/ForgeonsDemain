import type {
  CitizenBudget,
  CitizenBudgetRole,
  CitizenMeasureOverride,
  Costing,
  Evaluation,
  MacroBudget,
  Program,
  ProgramVersion,
  Proposition,
  PropositionState,
  PropositionVote,
  Simulation,
  User,
  VoteValue,
} from "@/types";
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
    patch: { title?: string; resume?: string; visibility?: Visibility },
  ): Promise<void> {
    const program = PROGRAMS.find((p) => p.id === programId);
    if (!program) return;
    if (patch.title !== undefined) program.title = patch.title;
    if (patch.resume !== undefined) program.resume = patch.resume;
    if (patch.visibility !== undefined) program.visibility = patch.visibility;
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

  async getVersion(id: string): Promise<ProgramVersion | null> {
    return PROGRAM_VERSIONS.find(v => v.id === id) ?? null;
  }
}
