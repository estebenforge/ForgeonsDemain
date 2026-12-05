import type { Prisma } from "@/generated/prisma/client";
import type {
  Badge,
  Bloc,
  Chapter,
  CitizenBudget,
  CitizenBudgetRole,
  CitizenMeasureOverride,
  Costing,
  Evaluation,
  IndicativeCosting,
  Intention,
  MacroBudget,
  Measure,
  Membership,
  PremiersJours,
  PremiersJoursItem,
  PremiersJoursPhase as DomainPJPhase,
  Program,
  ProgramVersion,
  Proposition,
  PropositionKind as DomainPropKind,
  PropositionPayload,
  PropositionState as DomainPropState,
  PropositionVote,
  Provenance,
  Role,
  Simulation,
  SmartObjective,
  Source,
  User,
  Visibility,
  VoteValue,
} from "@/types";
import type {
  BlocPatch,
  ChapterPatch,
  IntentionPatch,
  MeasurePatch,
} from "../tree-ops";
import type { DataStore, OAuthUserInput } from "../types";
import { getPrisma } from "./client";

const DEFAULT_COSTING: IndicativeCosting = {
  budget: { display: "—" },
  co2: { display: "—" },
  sols: { display: "—" },
  biodiversite: { display: "—" },
  eau: { display: "—" },
};

const PROGRAM_TREE_INCLUDE = {
  blocs: {
    orderBy: { order: "asc" as const },
    include: {
      chapters: {
        orderBy: { order: "asc" as const },
        include: {
          intentions: {
            orderBy: { order: "asc" as const },
            include: {
              measures: {
                orderBy: { order: "asc" as const },
              },
            },
          },
        },
      },
    },
  },
  premiersJours: {
    orderBy: { order: "asc" as const },
    include: {
      measure: {
        include: {
          intention: {
            include: {
              chapter: { include: { bloc: true } },
            },
          },
        },
      },
    },
  },
} as const;

type ProgramWithTree = Prisma.ProgramGetPayload<{
  include: typeof PROGRAM_TREE_INCLUDE;
}>;

type PrismaPropKind =
  | "nouvelle_mesure"
  | "modifier_mesure"
  | "supprimer_mesure"
  | "nouvelle_intention"
  | "modifier_intention"
  | "nouveau_chapitre"
  | "modifier_chapitre"
  | "nouveau_bloc"
  | "modifier_bloc"
  | "modifier_avant_propos"
  | "modifier_chiffrage";

type PrismaPropState =
  | "proposee"
  | "en_debat"
  | "en_vote"
  | "seuil_atteint"
  | "adoptee"
  | "refusee"
  | "retiree";

function toDbPropKind(kind: DomainPropKind): PrismaPropKind {
  switch (kind) {
    case "nouvelle-mesure":
      return "nouvelle_mesure";
    case "modifier-mesure":
      return "modifier_mesure";
    case "nouvelle-intention":
      return "nouvelle_intention";
    case "modifier-sens":
      return "modifier_intention";
  }
}

function fromDbPropKind(kind: PrismaPropKind): DomainPropKind {
  switch (kind) {
    case "nouvelle_mesure":
      return "nouvelle-mesure";
    case "modifier_mesure":
    case "modifier_chiffrage":
    case "supprimer_mesure":
      return "modifier-mesure";
    case "nouvelle_intention":
      return "nouvelle-intention";
    default:
      return "modifier-sens";
  }
}

function toDbPropState(state: DomainPropState): PrismaPropState {
  switch (state) {
    case "proposee":
      return "proposee";
    case "en-revue":
      return "en_debat";
    case "en-vote":
      return "en_vote";
    case "acceptee":
      return "adoptee";
    case "refusee":
      return "refusee";
    case "retiree":
      return "retiree";
  }
}

function fromDbPropState(state: PrismaPropState): DomainPropState {
  switch (state) {
    case "proposee":
      return "proposee";
    case "en_debat":
      return "en-revue";
    case "en_vote":
    case "seuil_atteint":
      return "en-vote";
    case "adoptee":
      return "acceptee";
    case "refusee":
      return "refusee";
    case "retiree":
      return "retiree";
  }
}

function toDbPJPhase(phase: DomainPJPhase): "jour_1" | "semaine_1" | "cent_jours" {
  switch (phase) {
    case "jour-1":
      return "jour_1";
    case "semaine-1":
      return "semaine_1";
    case "cent-jours":
      return "cent_jours";
  }
}

function fromDbPJPhase(phase: "jour_1" | "semaine_1" | "cent_jours"): DomainPJPhase {
  switch (phase) {
    case "jour_1":
      return "jour-1";
    case "semaine_1":
      return "semaine-1";
    case "cent_jours":
      return "cent-jours";
  }
}

function normalizeVersionLabel(v: string): string {
  return v.trim().replace(/^v+/i, "") || "0.1";
}

function asJson<T>(val: Prisma.JsonValue | null | undefined): T | undefined {
  if (val === null || val === undefined) return undefined;
  return val as unknown as T;
}

function toJsonInput(val: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(val)) as Prisma.InputJsonValue;
}

function mapPremiersJours(
  entries: ProgramWithTree["premiersJours"],
): PremiersJours | undefined {
  if (!entries.length) return undefined;
  const phases: Record<DomainPJPhase, PremiersJoursItem[]> = {
    "jour-1": [],
    "semaine-1": [],
    "cent-jours": [],
  };
  for (const e of entries) {
    const phase = fromDbPJPhase(e.phase);
    let label = e.measure?.title ?? e.legacyLabel ?? "";
    let blocLabel = e.measure?.intention.chapter.bloc.title ?? "";
    let isKey = e.measure
      ? e.measure.intention.keyMeasureId === e.measure.id
      : false;
    if (!e.measure && e.legacyLabel) {
      try {
        const parsed = JSON.parse(e.legacyLabel) as PremiersJoursItem;
        if (parsed && typeof parsed.label === "string") {
          label = parsed.label;
          blocLabel = parsed.blocLabel ?? "";
          isKey = Boolean(parsed.isKey);
        }
      } catch {
        // texte brut
      }
    }
    phases[phase].push({
      label,
      vehicule: e.vehicule,
      blocLabel,
      ...(isKey ? { isKey: true } : {}),
    });
  }
  return { phases };
}

function mapProgram(row: ProgramWithTree): Program {
  const blocs: Bloc[] = row.blocs.map((b) => ({
    id: b.id,
    title: b.title,
    ...(b.intro ? { intro: b.intro } : {}),
    ...(asJson<Provenance>(b.copiedFromSnapshot)
      ? { copiedFrom: asJson<Provenance>(b.copiedFromSnapshot) }
      : {}),
    ...(b.reuses > 0 ? { reuses: b.reuses } : {}),
    ...(Array.isArray(b.sources) && b.sources.length > 0
      ? { sources: asJson<Source[]>(b.sources) }
      : {}),
    chapters: b.chapters.map((c) => ({
      id: c.id,
      title: c.title,
      ...(c.intro ? { intro: c.intro } : {}),
      ...(asJson<Provenance>(c.copiedFromSnapshot)
        ? { copiedFrom: asJson<Provenance>(c.copiedFromSnapshot) }
        : {}),
      ...(c.reuses > 0 ? { reuses: c.reuses } : {}),
      ...(Array.isArray(c.sources) && c.sources.length > 0
        ? { sources: asJson<Source[]>(c.sources) }
        : {}),
      intentions: c.intentions.map((i) => ({
        id: i.id,
        title: i.title,
        sens: i.sens,
        keyMeasureId: i.keyMeasureId,
        ...(asJson<Provenance>(i.copiedFromSnapshot)
          ? { copiedFrom: asJson<Provenance>(i.copiedFromSnapshot) }
          : {}),
        ...(i.reuses > 0 ? { reuses: i.reuses } : {}),
        ...(Array.isArray(i.sources) && i.sources.length > 0
          ? { sources: asJson<Source[]>(i.sources) }
          : {}),
        measures: i.measures.map((m) => ({
          id: m.id,
          title: m.title,
          body: m.body,
          stars: m.starsCount,
          costing: asJson<IndicativeCosting>(m.legacyCosting) ?? DEFAULT_COSTING,
          ...(asJson<SmartObjective>(m.smartObjective)
            ? { smart: asJson<SmartObjective>(m.smartObjective) }
            : {}),
          ...(asJson<Provenance>(m.copiedFromSnapshot)
            ? { copiedFrom: asJson<Provenance>(m.copiedFromSnapshot) }
            : {}),
          ...(m.reuses > 0 ? { reuses: m.reuses } : {}),
          ...(Array.isArray(m.sources) && m.sources.length > 0
            ? { sources: asJson<Source[]>(m.sources) }
            : {}),
        })),
      })),
    })),
  }));

  const pj = mapPremiersJours(row.premiersJours);
  const macroBudget = asJson<MacroBudget>(row.macroBudget);

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    ownerId: row.ownerId,
    visibility: row.visibility as Visibility,
    version: normalizeVersionLabel(row.versionLabel),
    avantPropos: row.avantPropos,
    resume: row.resume,
    stars: row.starsCount,
    forks: row.forksCount,
    ...(row.forkedFromProgramId ? { forkedFrom: row.forkedFromProgramId } : {}),
    blocs,
    ...(pj ? { premiersJours: pj } : {}),
    ...(macroBudget ? { macroBudget } : {}),
    ...(row.pinnedCitizenBudgetId
      ? { pinnedCitizenBudgetId: row.pinnedCitizenBudgetId }
      : {}),
  };
}

function mapUser(u: {
  id: string;
  name: string;
  email: string | null;
  badge: string;
  verified: boolean;
}): User {
  return {
    id: u.id,
    name: u.name,
    ...(u.email ? { email: u.email } : {}),
    badge: u.badge as Badge,
    verified: u.verified,
  };
}

function mapDomainRole(role: string): Role {
  if (
    role === "proprietaire" ||
    role === "collaborateur" ||
    role === "moderateur" ||
    role === "contributeur" ||
    role === "auditeur"
  ) {
    return role;
  }
  return "contributeur";
}

function mapProposition(row: {
  id: string;
  number: number;
  programId: string;
  kind: PrismaPropKind;
  targetLabel: string;
  authorId: string;
  state: PrismaPropState;
  createdAt: Date;
  payload: Prisma.JsonValue;
  diff: Prisma.JsonValue;
}): Proposition {
  const diffMeta = (asJson<{
    createdLabel?: string;
    avant?: string;
    apres?: string;
    impact?: string;
    attestations?: { atteste: number; conteste: number };
    stars?: number;
  }>(row.diff) ?? {});
  const payload = asJson<PropositionPayload>(row.payload);

  return {
    id: row.id,
    number: row.number,
    programId: row.programId,
    kind: fromDbPropKind(row.kind),
    targetLabel: row.targetLabel,
    authorId: row.authorId,
    state: fromDbPropState(row.state),
    createdLabel:
      diffMeta.createdLabel ??
      row.createdAt.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    ...(diffMeta.avant ? { avant: diffMeta.avant } : {}),
    ...(diffMeta.apres ? { apres: diffMeta.apres } : {}),
    ...(diffMeta.impact ? { impact: diffMeta.impact } : {}),
    ...(diffMeta.attestations ? { attestations: diffMeta.attestations } : {}),
    ...(diffMeta.stars !== undefined ? { stars: diffMeta.stars } : {}),
    ...(payload && typeof payload === "object" && "kind" in payload ? { payload } : {}),
  };
}

async function insertBlocsTreeTx(
  tx: Prisma.TransactionClient,
  programId: string,
  blocs: Bloc[],
): Promise<void> {
  for (let bIdx = 0; bIdx < blocs.length; bIdx++) {
    const b = blocs[bIdx];
    await tx.bloc.create({
      data: {
        id: b.id,
        programId,
        title: b.title,
        intro: b.intro ?? null,
        order: bIdx,
        reuses: b.reuses ?? 0,
        sources: toJsonInput(b.sources ?? []),
        ...(b.copiedFrom ? { copiedFromSnapshot: toJsonInput(b.copiedFrom) } : {}),
      },
    });

    for (let cIdx = 0; cIdx < b.chapters.length; cIdx++) {
      const c = b.chapters[cIdx];
      await tx.chapter.create({
        data: {
          id: c.id,
          blocId: b.id,
          title: c.title,
          intro: c.intro ?? null,
          order: cIdx,
          reuses: c.reuses ?? 0,
          sources: toJsonInput(c.sources ?? []),
          ...(c.copiedFrom ? { copiedFromSnapshot: toJsonInput(c.copiedFrom) } : {}),
        },
      });

      for (let iIdx = 0; iIdx < c.intentions.length; iIdx++) {
        const i = c.intentions[iIdx];
        await tx.intention.create({
          data: {
            id: i.id,
            chapterId: c.id,
            title: i.title,
            sens: i.sens,
            keyMeasureId: null,
            order: iIdx,
            reuses: i.reuses ?? 0,
            sources: toJsonInput(i.sources ?? []),
            ...(i.copiedFrom ? { copiedFromSnapshot: toJsonInput(i.copiedFrom) } : {}),
          },
        });

        for (let mIdx = 0; mIdx < i.measures.length; mIdx++) {
          const m = i.measures[mIdx];
          await tx.measure.create({
            data: {
              id: m.id,
              intentionId: i.id,
              title: m.title,
              body: m.body,
              order: mIdx,
              starsCount: m.stars ?? 0,
              reuses: m.reuses ?? 0,
              legacyCosting: toJsonInput(m.costing ?? DEFAULT_COSTING),
              ...(m.smart ? { smartObjective: toJsonInput(m.smart) } : {}),
              ...(m.copiedFrom ? { copiedFromSnapshot: toJsonInput(m.copiedFrom) } : {}),
              sources: toJsonInput(m.sources ?? []),
            },
          });
        }

        if (i.keyMeasureId && i.measures.some((m) => m.id === i.keyMeasureId)) {
          await tx.intention.update({
            where: { id: i.id },
            data: { keyMeasureId: i.keyMeasureId },
          });
        }
      }
    }
  }
}

export class PrismaStore implements DataStore {
  async ping(): Promise<boolean> {
    const prisma = getPrisma();
    await prisma.$queryRaw`SELECT 1`;
    return true;
  }

  async listPrograms(): Promise<Program[]> {
    const prisma = getPrisma();
    const rows = await prisma.program.findMany({
      orderBy: { createdAt: "asc" },
      include: PROGRAM_TREE_INCLUDE,
    });
    return rows.map(mapProgram);
  }

  async listPublicPrograms(): Promise<Program[]> {
    const prisma = getPrisma();
    const rows = await prisma.program.findMany({
      where: { visibility: "public" },
      orderBy: { createdAt: "asc" },
      include: PROGRAM_TREE_INCLUDE,
    });
    return rows.map(mapProgram);
  }

  async getProgramBySlug(slug: string): Promise<Program | null> {
    const prisma = getPrisma();
    const row = await prisma.program.findUnique({
      where: { slug },
      include: PROGRAM_TREE_INCLUDE,
    });
    return row ? mapProgram(row) : null;
  }

  async getProgramById(id: string): Promise<Program | null> {
    const prisma = getPrisma();
    const row = await prisma.program.findUnique({
      where: { id },
      include: PROGRAM_TREE_INCLUDE,
    });
    return row ? mapProgram(row) : null;
  }

  async createProgram(program: Program, ownerId: string): Promise<void> {
    const prisma = getPrisma();
    await prisma.$transaction(async (tx) => {
      await tx.program.create({
        data: {
          id: program.id,
          slug: program.slug,
          title: program.title,
          ownerId,
          visibility: program.visibility,
          versionLabel: normalizeVersionLabel(program.version),
          avantPropos: program.avantPropos,
          resume: program.resume,
          starsCount: program.stars,
          forksCount: program.forks,
          ...(program.macroBudget
            ? { macroBudget: toJsonInput(program.macroBudget) }
            : {}),
          members: {
            create: { userId: ownerId, role: "proprietaire" },
          },
        },
      });
      await insertBlocsTreeTx(tx, program.id, program.blocs);

      if (program.premiersJours) {
        let order = 0;
        for (const phase of ["jour-1", "semaine-1", "cent-jours"] as DomainPJPhase[]) {
          for (const item of program.premiersJours.phases[phase] ?? []) {
            await tx.premiersJoursEntry.create({
              data: {
                programId: program.id,
                phase: toDbPJPhase(phase),
                vehicule: item.vehicule,
                legacyLabel: JSON.stringify(item),
                order: order++,
              },
            });
          }
        }
      }
    });
  }

  async updateProgram(
    programId: string,
    patch: { title?: string; resume?: string; visibility?: Visibility },
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.program.update({
      where: { id: programId },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.resume !== undefined ? { resume: patch.resume } : {}),
        ...(patch.visibility !== undefined
          ? {
              visibility: patch.visibility,
              ...(patch.visibility === "public" ? { publishedAt: new Date() } : {}),
            }
          : {}),
        revision: { increment: 1 },
      },
    });
  }

  async deleteProgram(programId: string): Promise<void> {
    const prisma = getPrisma();
    await prisma.program.delete({ where: { id: programId } });
  }

  async getUser(id: string): Promise<User | null> {
    const prisma = getPrisma();
    const u = await prisma.user.findUnique({ where: { id } });
    return u ? mapUser(u) : null;
  }

  async getUserByEmail(email: string): Promise<User | null> {
    const prisma = getPrisma();
    const u = await prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: "insensitive" } },
    });
    return u ? mapUser(u) : null;
  }

  async upsertOAuthUser(input: OAuthUserInput): Promise<User> {
    const prisma = getPrisma();
    const normalizedEmail = input.email.trim().toLowerCase();

    return prisma.$transaction(async (tx) => {
      const existingAccount = await tx.oAuthAccount.findUnique({
        where: {
          provider_providerAccountId: {
            provider: input.provider,
            providerAccountId: input.providerAccountId,
          },
        },
        include: { user: true },
      });
      if (existingAccount) {
        return mapUser(existingAccount.user);
      }

      let user = await tx.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: "insensitive" } },
      });

      if (!user) {
        user = await tx.user.create({
          data: {
            name: input.name || normalizedEmail.split("@")[0] || "Utilisateur",
            email: normalizedEmail,
            emailVerified: input.emailVerified,
            image: input.image ?? null,
            badge: "anonyme",
            verified: false,
          },
        });
      } else if (!user.emailVerified && input.emailVerified) {
        user = await tx.user.update({
          where: { id: user.id },
          data: { emailVerified: input.emailVerified },
        });
      }

      await tx.oAuthAccount.create({
        data: {
          userId: user.id,
          type: "oauth",
          provider: input.provider,
          providerAccountId: input.providerAccountId,
        },
      });

      return mapUser(user);
    });
  }

  async listUsers(): Promise<User[]> {
    const prisma = getPrisma();
    const rows = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
    return rows.map(mapUser);
  }

  async getRole(programId: string, userId: string): Promise<Role | null> {
    const prisma = getPrisma();
    const m = await prisma.programMember.findUnique({
      where: { programId_userId: { programId, userId } },
    });
    return m ? mapDomainRole(m.role) : null;
  }

  async listMemberships(programId: string): Promise<Membership[]> {
    const prisma = getPrisma();
    const rows = await prisma.programMember.findMany({
      where: { programId },
    });
    return rows.map((r) => ({
      programId: r.programId,
      userId: r.userId,
      role: mapDomainRole(r.role),
    }));
  }

  async listCostings(programId: string, kind: Costing["kind"]): Promise<Costing[]> {
    const prisma = getPrisma();
    const p = await prisma.program.findUnique({
      where: { id: programId },
      select: { legacyCostings: true },
    });
    const all = asJson<Costing[]>(p?.legacyCostings) ?? [];
    return all.filter((c) => c.kind === kind);
  }

  async getOfficialCosting(
    programId: string,
    kind: Costing["kind"],
  ): Promise<Costing | null> {
    const all = await this.listCostings(programId, kind);
    return all.find((c) => c.isOfficial) ?? null;
  }

  async listSimulations(
    programId: string,
    kind: Simulation["kind"],
  ): Promise<Simulation[]> {
    const prisma = getPrisma();
    const p = await prisma.program.findUnique({
      where: { id: programId },
      select: { legacySimulations: true },
    });
    const all = asJson<Simulation[]>(p?.legacySimulations) ?? [];
    return all.filter((s) => s.kind === kind);
  }

  async listEvaluations(
    programId: string,
    kind: Evaluation["kind"],
  ): Promise<Evaluation[]> {
    const prisma = getPrisma();
    const p = await prisma.program.findUnique({
      where: { id: programId },
      select: { legacyEvaluations: true },
    });
    const all = asJson<Evaluation[]>(p?.legacyEvaluations) ?? [];
    return all.filter((e) => e.kind === kind);
  }

  async listPropositions(programId: string): Promise<Proposition[]> {
    const prisma = getPrisma();
    const rows = await prisma.proposition.findMany({
      where: { programId },
      orderBy: { number: "desc" },
    });
    return rows.map((r) =>
      mapProposition({
        ...r,
        kind: r.kind as PrismaPropKind,
        state: r.state as PrismaPropState,
      }),
    );
  }

  async getProposition(id: string): Promise<Proposition | null> {
    const prisma = getPrisma();
    const r = await prisma.proposition.findUnique({ where: { id } });
    if (!r) return null;
    return mapProposition({
      ...r,
      kind: r.kind as PrismaPropKind,
      state: r.state as PrismaPropState,
    });
  }

  async createProposition(
    input: Omit<Proposition, "number">,
  ): Promise<Proposition> {
    const prisma = getPrisma();
    const created = await prisma.$transaction(async (tx) => {
      const agg = await tx.proposition.aggregate({
        where: { programId: input.programId },
        _max: { number: true },
      });
      const nextNum = (agg._max.number ?? 0) + 1;
      const targetId =
        input.payload && "measureId" in input.payload
          ? input.payload.measureId
          : input.payload && "intentionId" in input.payload
            ? input.payload.intentionId
            : input.payload && "chapterId" in input.payload
              ? input.payload.chapterId
              : input.programId;
      const targetType =
        input.payload?.kind === "modifier-mesure"
          ? "measure"
          : input.payload?.kind === "nouvelle-mesure" ||
              input.payload?.kind === "modifier-sens"
            ? "intention"
            : input.payload?.kind === "nouvelle-intention"
              ? "chapter"
              : "program";

      return tx.proposition.create({
        data: {
          id: input.id,
          programId: input.programId,
          number: nextNum,
          authorId: input.authorId,
          kind: toDbPropKind(input.kind),
          targetType,
          targetId,
          targetLabel: input.targetLabel,
          title: input.targetLabel,
          payload: toJsonInput(input.payload ?? {}),
          diff: toJsonInput({
            createdLabel: input.createdLabel,
            avant: input.avant,
            apres: input.apres,
            impact: input.impact,
            attestations: input.attestations,
            stars: input.stars,
          }),
          state: toDbPropState(input.state),
        },
      });
    });

    return mapProposition({
      ...created,
      kind: created.kind as PrismaPropKind,
      state: created.state as PrismaPropState,
    });
  }

  async updatePropositionState(
    id: string,
    state: DomainPropState,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.proposition.update({
      where: { id },
      data: {
        state: toDbPropState(state),
        ...(state === "acceptee" || state === "refusee"
          ? { decidedAt: new Date() }
          : {}),
      },
    });
  }

  async castVote(
    propositionId: string,
    userId: string,
    vote: VoteValue,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.propositionVote.upsert({
      where: { propositionId_userId: { propositionId, userId } },
      create: { propositionId, userId, vote },
      update: { vote },
    });
  }

  async listVotes(propositionId: string): Promise<PropositionVote[]> {
    const prisma = getPrisma();
    const rows = await prisma.propositionVote.findMany({
      where: { propositionId },
    });
    return rows.map((r) => ({
      propositionId: r.propositionId,
      userId: r.userId,
      vote: r.vote as VoteValue,
    }));
  }

  async getUserVote(
    propositionId: string,
    userId: string,
  ): Promise<VoteValue | null> {
    const prisma = getPrisma();
    const r = await prisma.propositionVote.findUnique({
      where: { propositionId_userId: { propositionId, userId } },
    });
    return r ? (r.vote as VoteValue) : null;
  }

  async ensureMembership(
    programId: string,
    userId: string,
    role: Role,
  ): Promise<void> {
    const prisma = getPrisma();
    const existing = await prisma.programMember.findUnique({
      where: { programId_userId: { programId, userId } },
    });
    if (!existing) {
      await prisma.programMember.create({
        data: { programId, userId, role },
      });
    }
  }

  async setMemberRole(
    programId: string,
    userId: string,
    role: Role,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.programMember.upsert({
      where: { programId_userId: { programId, userId } },
      create: { programId, userId, role },
      update: { role },
    });
  }

  async removeMember(programId: string, userId: string): Promise<void> {
    const prisma = getPrisma();
    await prisma.programMember.deleteMany({
      where: { programId, userId },
    });
  }

  // ── Écritures éditeur granulaires sur tables normalisées ──────────────────

  async updateMeasure(
    programId: string,
    measureId: string,
    patch: MeasurePatch,
  ): Promise<void> {
    const prisma = getPrisma();
    const current = await prisma.measure.findFirst({
      where: {
        id: measureId,
        intention: { chapter: { bloc: { programId } } },
      },
    });
    if (!current) return;

    const existingCosting =
      asJson<IndicativeCosting>(current.legacyCosting) ?? DEFAULT_COSTING;
    const nextCosting = patch.costing
      ? {
          budget: patch.costing.budget ?? existingCosting.budget,
          co2: patch.costing.co2 ?? existingCosting.co2,
          sols: patch.costing.sols ?? existingCosting.sols,
          biodiversite: patch.costing.biodiversite ?? existingCosting.biodiversite,
          eau: patch.costing.eau ?? existingCosting.eau,
        }
      : undefined;

    await prisma.measure.update({
      where: { id: measureId },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.body !== undefined ? { body: patch.body } : {}),
        ...(nextCosting ? { legacyCosting: toJsonInput(nextCosting) } : {}),
        ...(patch.smart !== undefined
          ? {
              smartObjective:
                patch.smart === null
                  ? (null as unknown as Prisma.InputJsonValue)
                  : toJsonInput(patch.smart),
            }
          : {}),
        ...(patch.sources !== undefined
          ? { sources: toJsonInput(patch.sources ?? []) }
          : {}),
        revision: { increment: 1 },
      },
    });
  }

  async updateIntention(
    programId: string,
    intentionId: string,
    patch: IntentionPatch,
  ): Promise<void> {
    const prisma = getPrisma();
    const current = await prisma.intention.findFirst({
      where: { id: intentionId, chapter: { bloc: { programId } } },
    });
    if (!current) return;

    await prisma.intention.update({
      where: { id: intentionId },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.sens !== undefined ? { sens: patch.sens } : {}),
        ...(patch.keyMeasureId !== undefined
          ? { keyMeasureId: patch.keyMeasureId }
          : {}),
        ...(patch.sources !== undefined
          ? { sources: toJsonInput(patch.sources ?? []) }
          : {}),
        revision: { increment: 1 },
      },
    });
  }

  async updateBloc(
    programId: string,
    blocId: string,
    patch: BlocPatch,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.bloc.updateMany({
      where: { id: blocId, programId },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.intro !== undefined ? { intro: patch.intro ?? null } : {}),
        ...(patch.sources !== undefined
          ? { sources: toJsonInput(patch.sources ?? []) }
          : {}),
        revision: { increment: 1 },
      },
    });
  }

  async updateChapter(
    programId: string,
    chapterId: string,
    patch: ChapterPatch,
  ): Promise<void> {
    const prisma = getPrisma();
    const current = await prisma.chapter.findFirst({
      where: { id: chapterId, bloc: { programId } },
    });
    if (!current) return;

    await prisma.chapter.update({
      where: { id: chapterId },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.intro !== undefined ? { intro: patch.intro ?? null } : {}),
        ...(patch.sources !== undefined
          ? { sources: toJsonInput(patch.sources ?? []) }
          : {}),
        revision: { increment: 1 },
      },
    });
  }

  async addBloc(programId: string, bloc: Bloc): Promise<void> {
    const prisma = getPrisma();
    await prisma.$transaction(async (tx) => {
      const count = await tx.bloc.count({ where: { programId } });
      await tx.bloc.create({
        data: {
          id: bloc.id,
          programId,
          title: bloc.title,
          intro: bloc.intro ?? null,
          order: count,
          reuses: bloc.reuses ?? 0,
          sources: toJsonInput(bloc.sources ?? []),
          ...(bloc.copiedFrom
            ? { copiedFromSnapshot: toJsonInput(bloc.copiedFrom) }
            : {}),
        },
      });
      for (let cIdx = 0; cIdx < bloc.chapters.length; cIdx++) {
        const c = bloc.chapters[cIdx];
        await tx.chapter.create({
          data: {
            id: c.id,
            blocId: bloc.id,
            title: c.title,
            intro: c.intro ?? null,
            order: cIdx,
            sources: toJsonInput(c.sources ?? []),
          },
        });
        for (let iIdx = 0; iIdx < c.intentions.length; iIdx++) {
          const i = c.intentions[iIdx];
          await tx.intention.create({
            data: {
              id: i.id,
              chapterId: c.id,
              title: i.title,
              sens: i.sens,
              order: iIdx,
              sources: toJsonInput(i.sources ?? []),
            },
          });
          for (let mIdx = 0; mIdx < i.measures.length; mIdx++) {
            const m = i.measures[mIdx];
            await tx.measure.create({
              data: {
                id: m.id,
                intentionId: i.id,
                title: m.title,
                body: m.body,
                order: mIdx,
                starsCount: m.stars ?? 0,
                legacyCosting: toJsonInput(m.costing ?? DEFAULT_COSTING),
                sources: toJsonInput(m.sources ?? []),
              },
            });
          }
          if (i.keyMeasureId && i.measures.some((m) => m.id === i.keyMeasureId)) {
            await tx.intention.update({
              where: { id: i.id },
              data: { keyMeasureId: i.keyMeasureId },
            });
          }
        }
      }
    });
  }

  async addChapter(
    programId: string,
    blocId: string,
    chapter: Chapter,
  ): Promise<void> {
    const prisma = getPrisma();
    const bloc = await prisma.bloc.findFirst({ where: { id: blocId, programId } });
    if (!bloc) return;
    const count = await prisma.chapter.count({ where: { blocId } });
    await prisma.$transaction(async (tx) => {
      await tx.chapter.create({
        data: {
          id: chapter.id,
          blocId,
          title: chapter.title,
          intro: chapter.intro ?? null,
          order: count,
          reuses: chapter.reuses ?? 0,
          sources: toJsonInput(chapter.sources ?? []),
          ...(chapter.copiedFrom
            ? { copiedFromSnapshot: toJsonInput(chapter.copiedFrom) }
            : {}),
        },
      });
      for (let iIdx = 0; iIdx < chapter.intentions.length; iIdx++) {
        const i = chapter.intentions[iIdx];
        await tx.intention.create({
          data: {
            id: i.id,
            chapterId: chapter.id,
            title: i.title,
            sens: i.sens,
            order: iIdx,
            sources: toJsonInput(i.sources ?? []),
          },
        });
        for (let mIdx = 0; mIdx < i.measures.length; mIdx++) {
          const m = i.measures[mIdx];
          await tx.measure.create({
            data: {
              id: m.id,
              intentionId: i.id,
              title: m.title,
              body: m.body,
              order: mIdx,
              starsCount: m.stars ?? 0,
              legacyCosting: toJsonInput(m.costing ?? DEFAULT_COSTING),
              sources: toJsonInput(m.sources ?? []),
            },
          });
        }
      }
    });
  }

  async addIntention(
    programId: string,
    chapterId: string,
    intention: Intention,
  ): Promise<void> {
    const prisma = getPrisma();
    const chapter = await prisma.chapter.findFirst({
      where: { id: chapterId, bloc: { programId } },
    });
    if (!chapter) return;
    const count = await prisma.intention.count({ where: { chapterId } });
    await prisma.$transaction(async (tx) => {
      await tx.intention.create({
        data: {
          id: intention.id,
          chapterId,
          title: intention.title,
          sens: intention.sens,
          order: count,
          reuses: intention.reuses ?? 0,
          sources: toJsonInput(intention.sources ?? []),
          ...(intention.copiedFrom
            ? { copiedFromSnapshot: toJsonInput(intention.copiedFrom) }
            : {}),
        },
      });
      for (let mIdx = 0; mIdx < intention.measures.length; mIdx++) {
        const m = intention.measures[mIdx];
        await tx.measure.create({
          data: {
            id: m.id,
            intentionId: intention.id,
            title: m.title,
            body: m.body,
            order: mIdx,
            starsCount: m.stars ?? 0,
            legacyCosting: toJsonInput(m.costing ?? DEFAULT_COSTING),
            sources: toJsonInput(m.sources ?? []),
          },
        });
      }
      if (
        intention.keyMeasureId &&
        intention.measures.some((m) => m.id === intention.keyMeasureId)
      ) {
        await tx.intention.update({
          where: { id: intention.id },
          data: { keyMeasureId: intention.keyMeasureId },
        });
      }
    });
  }

  async addMeasure(
    programId: string,
    intentionId: string,
    measure: Measure,
  ): Promise<void> {
    const prisma = getPrisma();
    const intention = await prisma.intention.findFirst({
      where: { id: intentionId, chapter: { bloc: { programId } } },
    });
    if (!intention) return;
    const count = await prisma.measure.count({ where: { intentionId } });
    await prisma.measure.create({
      data: {
        id: measure.id,
        intentionId,
        title: measure.title,
        body: measure.body,
        order: count,
        starsCount: measure.stars ?? 0,
        reuses: measure.reuses ?? 0,
        legacyCosting: toJsonInput(measure.costing ?? DEFAULT_COSTING),
        ...(measure.smart ? { smartObjective: toJsonInput(measure.smart) } : {}),
        ...(measure.copiedFrom
          ? { copiedFromSnapshot: toJsonInput(measure.copiedFrom) }
          : {}),
        sources: toJsonInput(measure.sources ?? []),
      },
    });
  }

  async replaceBlocs(programId: string, blocs: Bloc[]): Promise<void> {
    const prisma = getPrisma();
    await prisma.$transaction(async (tx) => {
      await tx.bloc.deleteMany({ where: { programId } });
      await insertBlocsTreeTx(tx, programId, blocs);
      await tx.program.update({
        where: { id: programId },
        data: { revision: { increment: 1 } },
      });
    });
  }

  async updateAvantPropos(programId: string, avantPropos: string): Promise<void> {
    const prisma = getPrisma();
    await prisma.program.update({
      where: { id: programId },
      data: { avantPropos, revision: { increment: 1 } },
    });
  }

  async updateMacroBudget(
    programId: string,
    macroBudget: MacroBudget,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.program.update({
      where: { id: programId },
      data: { macroBudget: toJsonInput(macroBudget), revision: { increment: 1 } },
    });
  }

  async setPinnedCitizenBudget(
    programId: string,
    budgetId: string | null,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.program.update({
      where: { id: programId },
      data: { pinnedCitizenBudgetId: budgetId },
    });
  }

  // ── Versioning ────────────────────────────────────────────────────────────

  async commitVersion(version: ProgramVersion): Promise<void> {
    const prisma = getPrisma();
    const label = normalizeVersionLabel(version.version);
    await prisma.$transaction(async (tx) => {
      const agg = await tx.programVersion.aggregate({
        where: { programId: version.programId },
        _max: { versionNumber: true },
      });
      const nextNum = (agg._max.versionNumber ?? 0) + 1;
      await tx.programVersion.create({
        data: {
          id: version.id,
          programId: version.programId,
          versionNumber: nextNum,
          label,
          commitMessage: version.message ?? null,
          createdById: version.createdBy,
          snapshot: toJsonInput({
            avantPropos: version.avantPropos,
            blocs: version.blocs,
            macroBudget: version.macroBudget,
          }),
        },
      });
      await tx.program.update({
        where: { id: version.programId },
        data: { versionLabel: label },
      });
    });
  }

  async listVersions(programId: string): Promise<ProgramVersion[]> {
    const prisma = getPrisma();
    const rows = await prisma.programVersion.findMany({
      where: { programId },
      orderBy: { versionNumber: "desc" },
    });
    return rows.map((r) => {
      const snap = (asJson<{
        avantPropos?: string;
        blocs?: Bloc[];
        macroBudget?: MacroBudget;
      }>(r.snapshot) ?? {});
      return {
        id: r.id,
        programId: r.programId,
        version: normalizeVersionLabel(r.label),
        message: r.commitMessage ?? "",
        createdBy: r.createdById,
        createdAt: r.createdAt.toISOString(),
        avantPropos: snap.avantPropos ?? "",
        blocs: snap.blocs ?? [],
        ...(snap.macroBudget ? { macroBudget: snap.macroBudget } : {}),
      };
    });
  }

  async getVersion(id: string): Promise<ProgramVersion | null> {
    const prisma = getPrisma();
    const r = await prisma.programVersion.findUnique({ where: { id } });
    if (!r) return null;
    const snap = (asJson<{
      avantPropos?: string;
      blocs?: Bloc[];
      macroBudget?: MacroBudget;
    }>(r.snapshot) ?? {});
    return {
      id: r.id,
      programId: r.programId,
      version: normalizeVersionLabel(r.label),
      message: r.commitMessage ?? "",
      createdBy: r.createdById,
      createdAt: r.createdAt.toISOString(),
      avantPropos: snap.avantPropos ?? "",
      blocs: snap.blocs ?? [],
      ...(snap.macroBudget ? { macroBudget: snap.macroBudget } : {}),
    };
  }

  // ── Simulations citoyennes ────────────────────────────────────────────────

  async createCitizenBudget(data: {
    id: string;
    programId: string;
    programSlug: string;
    ownerId: string;
    title: string;
    description?: string;
  }): Promise<CitizenBudget> {
    const prisma = getPrisma();
    const row = await prisma.citizenBudget.create({
      data: {
        id: data.id,
        programId: data.programId,
        ownerId: data.ownerId,
        title: data.title,
        description: data.description ?? null,
        members: {
          create: { userId: data.ownerId, role: "proprietaire" },
        },
      },
    });
    return {
      id: row.id,
      programId: row.programId,
      programSlug: data.programSlug,
      ownerId: row.ownerId,
      title: row.title,
      ...(row.description ? { description: row.description } : {}),
      overrides: {},
      createdAt: row.createdAt.toISOString(),
    };
  }

  async getCitizenBudget(id: string): Promise<CitizenBudget | null> {
    const prisma = getPrisma();
    const row = await prisma.citizenBudget.findUnique({
      where: { id },
      include: {
        program: { select: { slug: true } },
        overrides: true,
      },
    });
    if (!row) return null;
    const overrides: Record<string, CitizenMeasureOverride> = {};
    for (const o of row.overrides) {
      const legacy = asJson<CitizenMeasureOverride>(o.legacyOverride);
      if (legacy) overrides[o.measureId] = legacy;
    }
    const macro = asJson<MacroBudget>(row.macroBudget);
    return {
      id: row.id,
      programId: row.programId,
      programSlug: row.program.slug,
      ownerId: row.ownerId,
      title: row.title,
      ...(row.description ? { description: row.description } : {}),
      ...(macro ? { macro } : {}),
      overrides,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listCitizenBudgets(programId: string): Promise<CitizenBudget[]> {
    const prisma = getPrisma();
    const rows = await prisma.citizenBudget.findMany({
      where: { programId },
      orderBy: { createdAt: "desc" },
      include: {
        program: { select: { slug: true } },
        overrides: true,
      },
    });
    return rows.map((row) => {
      const overrides: Record<string, CitizenMeasureOverride> = {};
      for (const o of row.overrides) {
        const legacy = asJson<CitizenMeasureOverride>(o.legacyOverride);
        if (legacy) overrides[o.measureId] = legacy;
      }
      const macro = asJson<MacroBudget>(row.macroBudget);
      return {
        id: row.id,
        programId: row.programId,
        programSlug: row.program.slug,
        ownerId: row.ownerId,
        title: row.title,
        ...(row.description ? { description: row.description } : {}),
        ...(macro ? { macro } : {}),
        overrides,
        createdAt: row.createdAt.toISOString(),
      };
    });
  }

  async updateCitizenBudget(
    id: string,
    patch: {
      title?: string;
      description?: string;
      macro?: MacroBudget | null;
      overrides?: Record<string, CitizenMeasureOverride>;
    },
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.$transaction(async (tx) => {
      await tx.citizenBudget.update({
        where: { id },
        data: {
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined
            ? { description: patch.description ?? null }
            : {}),
          ...(patch.macro !== undefined
            ? {
                macroBudget:
                  patch.macro === null
                    ? (null as unknown as Prisma.InputJsonValue)
                    : toJsonInput(patch.macro),
              }
            : {}),
        },
      });
      if (patch.overrides !== undefined) {
        await tx.citizenMeasureOverride.deleteMany({
          where: { citizenBudgetId: id },
        });
        const entries = Object.entries(patch.overrides);
        if (entries.length > 0) {
          const validMeasures = await tx.measure.findMany({
            where: { id: { in: entries.map(([mId]) => mId) } },
            select: { id: true },
          });
          const validIds = new Set(validMeasures.map((m) => m.id));
          for (const [measureId, ov] of entries) {
            if (!validIds.has(measureId)) continue;
            await tx.citizenMeasureOverride.create({
              data: {
                citizenBudgetId: id,
                measureId,
                legacyOverride: toJsonInput(ov),
              },
            });
          }
        }
      }
    });
  }

  async deleteCitizenBudget(id: string): Promise<void> {
    const prisma = getPrisma();
    await prisma.citizenBudget.delete({ where: { id } });
  }

  async getCitizenBudgetRole(
    budgetId: string,
    userId: string,
  ): Promise<CitizenBudgetRole | null> {
    const prisma = getPrisma();
    const r = await prisma.citizenBudgetMember.findUnique({
      where: { citizenBudgetId_userId: { citizenBudgetId: budgetId, userId } },
    });
    return r ? (r.role as CitizenBudgetRole) : null;
  }

  async listCitizenBudgetMembers(
    budgetId: string,
  ): Promise<{ userId: string; role: CitizenBudgetRole }[]> {
    const prisma = getPrisma();
    const rows = await prisma.citizenBudgetMember.findMany({
      where: { citizenBudgetId: budgetId },
    });
    return rows.map((r) => ({
      userId: r.userId,
      role: r.role as CitizenBudgetRole,
    }));
  }

  async addCitizenBudgetMember(
    budgetId: string,
    userId: string,
    role: CitizenBudgetRole,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.citizenBudgetMember.upsert({
      where: { citizenBudgetId_userId: { citizenBudgetId: budgetId, userId } },
      create: { citizenBudgetId: budgetId, userId, role },
      update: { role },
    });
  }

  async removeCitizenBudgetMember(
    budgetId: string,
    userId: string,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.citizenBudgetMember.deleteMany({
      where: { citizenBudgetId: budgetId, userId },
    });
  }
}
