import { randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import type {
  AttestationAspect,
  AttestationRecord,
  AttestationStance,
  AttestationTargetType,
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
  InvitationLink,
  MacroBudget,
  Measure,
  MeasureStatus,
  Membership,
  NotificationItem,
  NotificationType,
  Organization,
  OrganizationMember,
  OrganizationRole,
  PremiersJours,
  PremiersJoursItem,
  PremiersJoursPhase as DomainPJPhase,
  Program,
  ProgramGovernance,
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
  Thread,
  ThreadComment,
  ThreadScope,
  ThreadStatus,
  ThreadTargetType,
  User,
  Visibility,
  VoteValue,
} from "@/types";
import { ROLE_RANK } from "@/lib/permissions";
import { cloneBloc } from "@/lib/fork";
import {
  createRawPreviewToken,
  hashPreviewToken,
  verifyPreviewTokenHash,
} from "@/lib/preview-token";
import {
  BUDGET_VERT_AXES,
  fromDbBudgetUnit,
  toDbBudgetUnit,
  type AxisQualificationV2,
  type BudgetHorizon,
  type BudgetKind,
  type BudgetVertAxisId,
  type BudgetVertState,
  type CitizenMeasureOverrideV2,
  type MeasureBudgetV2,
  type MeasureEcologyV2,
  type MeasureRelationItem,
  type MeasureRelationType,
  type PhysicalEcologyV2,
  type YearOffset,
} from "@/lib/chiffrage/v2";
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
                include: {
                  ecoAssessments: true,
                  outgoingRelations: true,
                },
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
      ...(e.measureId ? { measureId: e.measureId } : {}),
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
        measures: i.measures.map((m) => {
          const budgetV2 = mapDbMeasureBudgetV2(m);
          const ecologieV2 = mapDbMeasureEcologyV2(m);
          const relations: MeasureRelationItem[] = m.outgoingRelations.map((r) => ({
            id: r.id,
            sourceMeasureId: r.sourceMeasureId,
            targetMeasureId: r.targetMeasureId,
            type: r.type as MeasureRelationType,
            ...(r.note ? { note: r.note } : {}),
          }));
          return {
            id: m.id,
            title: m.title,
            body: m.body,
            status: m.status as MeasureStatus,
            stars: m.starsCount,
            costing: asJson<IndicativeCosting>(m.legacyCosting) ?? DEFAULT_COSTING,
            ...(budgetV2 ? { budgetV2 } : {}),
            ...(ecologieV2 ? { ecologieV2 } : {}),
            ...(relations.length > 0 ? { relations } : {}),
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
          };
        }),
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
    ...(row.organizationId ? { organizationId: row.organizationId } : {}),
    visibility: row.visibility as Visibility,
    version: normalizeVersionLabel(row.versionLabel),
    ...(row.publishedVersionId ? { publishedVersionId: row.publishedVersionId } : {}),
    ...(row.publishedAt ? { publishedAt: row.publishedAt.toISOString() } : {}),
    ...(row.previewTokenHash &&
    (!row.previewTokenExpiresAt || row.previewTokenExpiresAt.getTime() > Date.now())
      ? {
          hasActivePreviewToken: true,
          ...(row.previewTokenExpiresAt
            ? { previewTokenExpiresAt: row.previewTokenExpiresAt.toISOString() }
            : {}),
        }
      : {}),
    governance: {
      voteMode: row.voteMode as "COUNT" | "PERCENT",
      voteThresholdCount: row.voteThresholdCount,
      voteThresholdPercent: row.voteThresholdPercent,
      voteMinVoters: row.voteMinVoters,
      voteDurationDays: row.voteDurationDays,
      propositionsPolicy: row.propositionsPolicy as "membres_uniquement" | "ouvert_a_tous",
    },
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
    role === "gestionnaire_budget" ||
    role === "referent" ||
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
  refusalReason?: string | null;
  voteClosesAt?: Date | null;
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
    ...(row.refusalReason ? { refusalReason: row.refusalReason } : {}),
    ...(row.voteClosesAt ? { voteClosesAt: row.voteClosesAt.toISOString() } : {}),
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
              status: m.status ?? "idee",
              starsCount: m.stars ?? 0,
              reuses: m.reuses ?? 0,
              legacyCosting: toJsonInput(m.costing ?? DEFAULT_COSTING),
              ...(m.budgetV2 ? toDbBudgetColumns(m.budgetV2) : {}),
              ...(m.ecologieV2?.physical ? toDbPhysicalColumns(m.ecologieV2.physical) : {}),
              ...(m.smart ? { smartObjective: toJsonInput(m.smart) } : {}),
              ...(m.copiedFrom ? { copiedFromSnapshot: toJsonInput(m.copiedFrom) } : {}),
              sources: toJsonInput(m.sources ?? []),
            },
          });

          if (m.ecologieV2) {
            const ecoRows = BUDGET_VERT_AXES.map((axis) => {
              const q = m.ecologieV2?.axes[axis];
              if (!q || (q.state === "neutre" && !q.justification && !q.sourceUrl)) {
                return null;
              }
              return {
                measureId: m.id,
                axis,
                state: q.state,
                justification: q.justification ?? null,
                sourceUrl: q.sourceUrl ?? null,
                methodologyVersion: "v2",
              };
            }).filter((r): r is NonNullable<typeof r> => r !== null);
            if (ecoRows.length > 0) {
              await tx.measureEcoAssessment.createMany({ data: ecoRows });
            }
          }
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

  // Pass 2 : restaurer les liens entre mesures si présents
  const allMeasureIds = new Set(
    blocs.flatMap((b) =>
      b.chapters.flatMap((c) => c.intentions.flatMap((i) => i.measures.map((m) => m.id))),
    ),
  );
  for (const b of blocs) {
    for (const c of b.chapters) {
      for (const i of c.intentions) {
        for (const m of i.measures) {
          for (const rel of m.relations ?? []) {
            if (
              rel.sourceMeasureId === m.id &&
              rel.targetMeasureId !== m.id &&
              allMeasureIds.has(rel.targetMeasureId)
            ) {
              await tx.measureRelation.create({
                data: {
                  sourceMeasureId: rel.sourceMeasureId,
                  targetMeasureId: rel.targetMeasureId,
                  type: rel.type,
                  note: rel.note ?? null,
                },
              });
            }
          }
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

  async listPublicProgramSlugs(): Promise<Array<{ slug: string; updatedAt?: string }>> {
    const prisma = getPrisma();
    const rows = await prisma.program.findMany({
      where: { visibility: "public" },
      select: { slug: true, updatedAt: true },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((r) => ({
      slug: r.slug,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async listUserPrograms(userId: string): Promise<Array<{ program: Program; role: Role }>> {
    const prisma = getPrisma();
    const rows = await prisma.program.findMany({
      where: {
        OR: [{ ownerId: userId }, { members: { some: { userId } } }],
      },
      orderBy: { createdAt: "asc" },
      include: {
        ...PROGRAM_TREE_INCLUDE,
        members: { where: { userId }, select: { role: true } },
      },
    });
    return rows.map((row) => ({
      program: mapProgram(row),
      role: (row.members[0]?.role as Role | undefined) ?? "proprietaire",
    }));
  }

  async listUserProgramSummaries(userId: string) {
    const prisma = getPrisma();
    const rows = await prisma.program.findMany({
      where: {
        OR: [{ ownerId: userId }, { members: { some: { userId } } }],
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        slug: true,
        title: true,
        visibility: true,
        versionLabel: true,
        members: { where: { userId }, select: { role: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      visibility: r.visibility as Visibility,
      version: normalizeVersionLabel(r.versionLabel),
      role: (r.members[0]?.role as Role | undefined) ?? "proprietaire",
    }));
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
          ...(program.organizationId ? { organizationId: program.organizationId } : {}),
          visibility: program.visibility,
          versionLabel: normalizeVersionLabel(program.version),
          avantPropos: program.avantPropos,
          resume: program.resume,
          starsCount: program.stars,
          forksCount: program.forks,
          ...(program.forkedFrom ? { forkedFromProgramId: program.forkedFrom } : {}),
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
    patch: {
      title?: string;
      resume?: string;
      visibility?: Visibility;
      organizationId?: string | null;
    },
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.program.update({
      where: { id: programId },
      data: {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.resume !== undefined ? { resume: patch.resume } : {}),
        ...(patch.organizationId !== undefined
          ? { organizationId: patch.organizationId }
          : {}),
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

  async updateProgramGovernance(
    programId: string,
    governance: ProgramGovernance,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.program.update({
      where: { id: programId },
      data: {
        voteMode: governance.voteMode,
        voteThresholdCount: governance.voteThresholdCount,
        voteThresholdPercent: governance.voteThresholdPercent,
        voteMinVoters: governance.voteMinVoters ?? null,
        voteDurationDays: governance.voteDurationDays ?? null,
        propositionsPolicy: governance.propositionsPolicy,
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

  async updateUserName(userId: string, name: string): Promise<User | null> {
    const prisma = getPrisma();
    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) return null;
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { name },
    });
    return mapUser(updated);
  }

  async deleteUserAccount(userId: string): Promise<{ mode: "deleted" | "anonymized" }> {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) return { mode: "deleted" };

      // 1. Supprimer les jetons, comptes OAuth, notifications, étoiles, invitations,
      //    adhésions, simulations citoyennes et brouillons privés appartenant au compte.
      if (user.email) {
        await tx.verificationToken.deleteMany({
          where: { identifier: { equals: user.email, mode: "insensitive" } },
        });
      }
      await tx.oAuthAccount.deleteMany({ where: { userId } });
      await tx.apiToken.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({
        where: { OR: [{ userId }, { actorId: userId }] },
      });
      await tx.star.deleteMany({ where: { userId } });
      await tx.invitationLink.deleteMany({ where: { createdById: userId } });
      await tx.blocReferent.deleteMany({ where: { userId } });
      await tx.programMember.deleteMany({ where: { userId } });
      await tx.organizationMember.deleteMany({ where: { userId } });
      await tx.citizenBudgetMember.deleteMany({ where: { userId } });
      await tx.citizenBudget.deleteMany({ where: { ownerId: userId } });
      await tx.propositionVote.deleteMany({ where: { userId } });
      await tx.program.deleteMany({
        where: { ownerId: userId, visibility: "prive" },
      });

      // 2. Vérifier s'il reste des contributions publiques référencées en ON DELETE RESTRICT
      const [
        publicProgramsCount,
        versionsCount,
        threadsCount,
        commentsCount,
        propositionsCount,
        attestationsCount,
      ] = await Promise.all([
        tx.program.count({ where: { ownerId: userId } }),
        tx.programVersion.count({ where: { createdById: userId } }),
        tx.thread.count({ where: { authorId: userId } }),
        tx.comment.count({ where: { authorId: userId } }),
        tx.proposition.count({ where: { authorId: userId } }),
        tx.attestation.count({ where: { auditorId: userId } }),
      ]);

      const hasHistoricalRefs =
        publicProgramsCount +
          versionsCount +
          threadsCount +
          commentsCount +
          propositionsCount +
          attestationsCount >
        0;

      if (!hasHistoricalRefs) {
        await tx.user.delete({ where: { id: userId } });
        return { mode: "deleted" };
      }

      // Anonymisation irréversible conforme RGPD (préserve l'historique public append-only)
      await tx.user.update({
        where: { id: userId },
        data: {
          name: "Compte supprimé",
          email: `deleted-${userId}@anonymized.invalid`,
          image: null,
          emailVerified: null,
          verified: false,
          badge: "anonyme",
        },
      });
      return { mode: "anonymized" };
    });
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

  async upsertEmailUser(email: string, name?: string): Promise<User> {
    const prisma = getPrisma();
    const normalizedEmail = email.trim().toLowerCase();
    const now = new Date();

    const existing = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: "insensitive" } },
    });

    if (existing) {
      if (!existing.emailVerified) {
        const updated = await prisma.user.update({
          where: { id: existing.id },
          data: { emailVerified: now },
        });
        return mapUser(updated);
      }
      return mapUser(existing);
    }

    const displayName =
      name?.trim() || normalizedEmail.split("@")[0] || "Utilisateur";
    const created = await prisma.user.create({
      data: {
        name: displayName,
        email: normalizedEmail,
        emailVerified: now,
        badge: "anonyme",
        verified: false,
      },
    });
    return mapUser(created);
  }

  async createVerificationToken(
    identifier: string,
    tokenHash: string,
    expires: Date,
  ): Promise<void> {
    const prisma = getPrisma();
    const normalized = identifier.trim().toLowerCase();
    await prisma.$transaction([
      prisma.verificationToken.deleteMany({
        where: {
          OR: [{ identifier: normalized }, { expires: { lt: new Date() } }],
        },
      }),
      prisma.verificationToken.create({
        data: {
          identifier: normalized,
          token: tokenHash,
          expires,
        },
      }),
    ]);
  }

  async consumeVerificationToken(
    identifier: string,
    tokenHash: string,
  ): Promise<boolean> {
    const prisma = getPrisma();
    const normalized = identifier.trim().toLowerCase();
    const res = await prisma.verificationToken.deleteMany({
      where: {
        identifier: normalized,
        token: tokenHash,
        expires: { gt: new Date() },
      },
    });
    return res.count > 0;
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
    meta?: { decidedById?: string; refusalReason?: string; voteClosesAt?: string | null },
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.proposition.update({
      where: { id },
      data: {
        state: toDbPropState(state),
        ...(state === "acceptee" || state === "refusee"
          ? {
              decidedAt: new Date(),
              ...(meta?.decidedById ? { decidedById: meta.decidedById } : {}),
            }
          : {}),
        ...(meta?.refusalReason !== undefined
          ? { refusalReason: meta.refusalReason }
          : {}),
        ...(meta?.voteClosesAt !== undefined
          ? { voteClosesAt: meta.voteClosesAt ? new Date(meta.voteClosesAt) : null }
          : {}),
      },
    });
  }

  async tryTransitionPropositionState(
    id: string,
    allowedFrom: DomainPropState[],
    to: DomainPropState,
    meta?: { decidedById?: string; refusalReason?: string; voteClosesAt?: string | null },
  ): Promise<boolean> {
    if (allowedFrom.length === 0) return false;
    const prisma = getPrisma();
    const res = await prisma.proposition.updateMany({
      where: {
        id,
        state: { in: allowedFrom.map(toDbPropState) },
      },
      data: {
        state: toDbPropState(to),
        ...(to === "acceptee" || to === "refusee"
          ? {
              decidedAt: new Date(),
              ...(meta?.decidedById ? { decidedById: meta.decidedById } : {}),
            }
          : {}),
        ...(meta?.refusalReason !== undefined
          ? { refusalReason: meta.refusalReason }
          : {}),
        ...(meta?.voteClosesAt !== undefined
          ? { voteClosesAt: meta.voteClosesAt ? new Date(meta.voteClosesAt) : null }
          : {}),
      },
    });
    return res.count > 0;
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
    const isEmptyEcologyReset =
      patch.ecologieV2 !== undefined &&
      Object.values(patch.ecologieV2.axes ?? {}).every(
        (q) => !q || (q.state === "neutre" && !q.justification && !q.sourceUrl),
      ) &&
      patch.ecologieV2.physical?.co2TonnesPerYear === undefined &&
      patch.ecologieV2.physical?.solsHectares === undefined &&
      patch.ecologieV2.physical?.eauMillionM3PerYear === undefined;
    const nextCosting =
      patch.costing || isEmptyEcologyReset
        ? {
            budget: patch.costing?.budget ?? existingCosting.budget,
            co2: isEmptyEcologyReset
              ? { display: "n/a" }
              : (patch.costing?.co2 ?? existingCosting.co2),
            sols: isEmptyEcologyReset
              ? { display: "n/a" }
              : (patch.costing?.sols ?? existingCosting.sols),
            biodiversite: isEmptyEcologyReset
              ? { display: "≈" }
              : (patch.costing?.biodiversite ?? existingCosting.biodiversite),
            eau: isEmptyEcologyReset
              ? { display: "n/a" }
              : (patch.costing?.eau ?? existingCosting.eau),
          }
        : undefined;

    await prisma.$transaction(async (tx) => {
      await tx.measure.update({
        where: { id: measureId },
        data: {
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.body !== undefined ? { body: patch.body } : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.reuses !== undefined ? { reuses: patch.reuses } : {}),
          ...(patch.copiedFrom !== undefined
            ? {
                copiedFromSnapshot: patch.copiedFrom
                  ? toJsonInput(patch.copiedFrom)
                  : Prisma.DbNull,
              }
            : {}),
          ...((() => {
            const merged = mergeLegacyWithMacroV3(
              current.legacyCosting,
              nextCosting,
              patch.budgetV2,
            );
            return merged !== undefined
              ? { legacyCosting: toJsonInput(merged) }
              : {};
          })()),
          ...(patch.budgetV2 !== undefined ? toDbBudgetColumns(patch.budgetV2) : {}),
          ...(patch.ecologieV2 !== undefined
            ? toDbPhysicalColumns(patch.ecologieV2.physical)
            : {}),
          ...(patch.smart !== undefined
            ? {
                smartObjective:
                  patch.smart === null
                    ? Prisma.DbNull
                    : toJsonInput(patch.smart),
              }
            : {}),
          ...(patch.sources !== undefined
            ? { sources: toJsonInput(patch.sources ?? []) }
            : {}),
          revision: { increment: 1 },
        },
      });

      if (patch.ecologieV2 !== undefined) {
        await tx.measureEcoAssessment.deleteMany({ where: { measureId } });
        const rows = BUDGET_VERT_AXES.map((axis) => {
          const q = patch.ecologieV2?.axes[axis];
          if (!q || (q.state === "neutre" && !q.justification && !q.sourceUrl)) {
            return null;
          }
          return {
            measureId,
            axis,
            state: q.state,
            justification: q.justification ?? null,
            sourceUrl: q.sourceUrl ?? null,
            methodologyVersion: "v2",
          };
        }).filter((r): r is NonNullable<typeof r> => r !== null);
        if (rows.length > 0) {
          await tx.measureEcoAssessment.createMany({ data: rows });
        }
      }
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
        ...(patch.reuses !== undefined ? { reuses: patch.reuses } : {}),
        ...(patch.copiedFrom !== undefined
          ? {
              copiedFromSnapshot: patch.copiedFrom
                ? toJsonInput(patch.copiedFrom)
                : Prisma.DbNull,
            }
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
        ...(patch.reuses !== undefined ? { reuses: patch.reuses } : {}),
        ...(patch.copiedFrom !== undefined
          ? {
              copiedFromSnapshot: patch.copiedFrom
                ? toJsonInput(patch.copiedFrom)
                : Prisma.DbNull,
            }
          : {}),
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
        ...(patch.reuses !== undefined ? { reuses: patch.reuses } : {}),
        ...(patch.copiedFrom !== undefined
          ? {
              copiedFromSnapshot: patch.copiedFrom
                ? toJsonInput(patch.copiedFrom)
                : Prisma.DbNull,
            }
          : {}),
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
            reuses: c.reuses ?? 0,
            sources: toJsonInput(c.sources ?? []),
            ...(c.copiedFrom
              ? { copiedFromSnapshot: toJsonInput(c.copiedFrom) }
              : {}),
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
              reuses: i.reuses ?? 0,
              sources: toJsonInput(i.sources ?? []),
              ...(i.copiedFrom
                ? { copiedFromSnapshot: toJsonInput(i.copiedFrom) }
                : {}),
            },
          });
          for (let mIdx = 0; mIdx < i.measures.length; mIdx++) {
            await createMeasureRowTx(tx, i.id, i.measures[mIdx], mIdx);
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
            reuses: i.reuses ?? 0,
            sources: toJsonInput(i.sources ?? []),
            ...(i.copiedFrom
              ? { copiedFromSnapshot: toJsonInput(i.copiedFrom) }
              : {}),
          },
        });
        for (let mIdx = 0; mIdx < i.measures.length; mIdx++) {
          await createMeasureRowTx(tx, i.id, i.measures[mIdx], mIdx);
        }
        if (i.keyMeasureId && i.measures.some((m) => m.id === i.keyMeasureId)) {
          await tx.intention.update({
            where: { id: i.id },
            data: { keyMeasureId: i.keyMeasureId },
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
        await createMeasureRowTx(tx, intention.id, intention.measures[mIdx], mIdx);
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
    await prisma.$transaction(async (tx) => {
      await createMeasureRowTx(tx, intentionId, measure, count);
    });
  }

  async replaceBlocs(programId: string, blocs: Bloc[]): Promise<void> {
    const prisma = getPrisma();
    await prisma.$transaction(async (tx) => {
      // Diff / upsert par ID : ne supprime JAMAIS les nœuds conservés, afin de
      // préserver les FK `ON DELETE CASCADE` (bloc_referents, premiers_jours_entries,
      // citizen_measure_overrides, etc.) lors d'un réordonnancement ou d'une adoption.
      const [existingBlocs, existingChapters, existingIntentions, existingMeasures] =
        await Promise.all([
          tx.bloc.findMany({ where: { programId }, select: { id: true } }),
          tx.chapter.findMany({ where: { bloc: { programId } }, select: { id: true } }),
          tx.intention.findMany({
            where: { chapter: { bloc: { programId } } },
            select: { id: true },
          }),
          tx.measure.findMany({
            where: { intention: { chapter: { bloc: { programId } } } },
            select: { id: true, legacyCosting: true },
          }),
        ]);

      const existingBlocIds = new Set(existingBlocs.map((b) => b.id));
      const existingChapterIds = new Set(existingChapters.map((c) => c.id));
      const existingIntentionIds = new Set(existingIntentions.map((i) => i.id));
      const existingMeasureLegacy = new Map(
        existingMeasures.map((m) => [m.id, m.legacyCosting]),
      );

      const nextBlocIds = new Set<string>();
      const nextChapterIds = new Set<string>();
      const nextIntentionIds = new Set<string>();
      const nextMeasureIds = new Set<string>();

      // Libère temporairement keyMeasureId sur les intentions existantes pour éviter
      // toute collision sur la contrainte @unique(key_measure_id) si une mesure clé change d'intention.
      if (existingIntentionIds.size > 0) {
        await tx.intention.updateMany({
          where: { chapter: { bloc: { programId } } },
          data: { keyMeasureId: null },
        });
      }

      // Pass 1 : upsert top-down (Blocs → Chapitres → Intentions → Mesures)
      for (let bIdx = 0; bIdx < blocs.length; bIdx++) {
        const b = blocs[bIdx];
        nextBlocIds.add(b.id);
        const blocData = {
          programId,
          title: b.title,
          intro: b.intro ?? null,
          order: bIdx,
          reuses: b.reuses ?? 0,
          sources: toJsonInput(b.sources ?? []),
          copiedFromSnapshot: b.copiedFrom ? toJsonInput(b.copiedFrom) : Prisma.DbNull,
        };
        if (existingBlocIds.has(b.id)) {
          await tx.bloc.update({
            where: { id: b.id },
            data: { ...blocData, revision: { increment: 1 } },
          });
        } else {
          await tx.bloc.create({ data: { id: b.id, ...blocData } });
        }

        for (let cIdx = 0; cIdx < b.chapters.length; cIdx++) {
          const c = b.chapters[cIdx];
          nextChapterIds.add(c.id);
          const chapterData = {
            blocId: b.id,
            title: c.title,
            intro: c.intro ?? null,
            order: cIdx,
            reuses: c.reuses ?? 0,
            sources: toJsonInput(c.sources ?? []),
            copiedFromSnapshot: c.copiedFrom ? toJsonInput(c.copiedFrom) : Prisma.DbNull,
          };
          if (existingChapterIds.has(c.id)) {
            await tx.chapter.update({
              where: { id: c.id },
              data: { ...chapterData, revision: { increment: 1 } },
            });
          } else {
            await tx.chapter.create({ data: { id: c.id, ...chapterData } });
          }

          for (let iIdx = 0; iIdx < c.intentions.length; iIdx++) {
            const i = c.intentions[iIdx];
            nextIntentionIds.add(i.id);
            const intentionData = {
              chapterId: c.id,
              title: i.title,
              sens: i.sens,
              keyMeasureId: null,
              order: iIdx,
              reuses: i.reuses ?? 0,
              sources: toJsonInput(i.sources ?? []),
              copiedFromSnapshot: i.copiedFrom ? toJsonInput(i.copiedFrom) : Prisma.DbNull,
            };
            if (existingIntentionIds.has(i.id)) {
              await tx.intention.update({
                where: { id: i.id },
                data: { ...intentionData, revision: { increment: 1 } },
              });
            } else {
              await tx.intention.create({ data: { id: i.id, ...intentionData } });
            }

            for (let mIdx = 0; mIdx < i.measures.length; mIdx++) {
              const m = i.measures[mIdx];
              nextMeasureIds.add(m.id);
              const prevLegacy = existingMeasureLegacy.get(m.id);
              const mergedLegacy =
                mergeLegacyWithMacroV3(
                  prevLegacy ?? m.costing ?? DEFAULT_COSTING,
                  m.costing ?? DEFAULT_COSTING,
                  m.budgetV2,
                ) ?? (m.costing ?? DEFAULT_COSTING);
              const measureData = {
                intentionId: i.id,
                title: m.title,
                body: m.body,
                order: mIdx,
                status: m.status ?? "idee",
                starsCount: m.stars ?? 0,
                reuses: m.reuses ?? 0,
                legacyCosting: toJsonInput(mergedLegacy),
                ...(m.budgetV2 ? toDbBudgetColumns(m.budgetV2) : {}),
                ...(m.ecologieV2?.physical
                  ? toDbPhysicalColumns(m.ecologieV2.physical)
                  : {}),
                smartObjective: m.smart ? toJsonInput(m.smart) : Prisma.DbNull,
                copiedFromSnapshot: m.copiedFrom
                  ? toJsonInput(m.copiedFrom)
                  : Prisma.DbNull,
                sources: toJsonInput(m.sources ?? []),
              };
              if (existingMeasureLegacy.has(m.id)) {
                await tx.measure.update({
                  where: { id: m.id },
                  data: { ...measureData, revision: { increment: 1 } },
                });
              } else {
                await tx.measure.create({ data: { id: m.id, ...measureData } });
              }

              if (m.ecologieV2 !== undefined) {
                await tx.measureEcoAssessment.deleteMany({ where: { measureId: m.id } });
                const ecoRows = BUDGET_VERT_AXES.map((axis) => {
                  const q = m.ecologieV2?.axes[axis];
                  if (!q || (q.state === "neutre" && !q.justification && !q.sourceUrl)) {
                    return null;
                  }
                  return {
                    measureId: m.id,
                    axis,
                    state: q.state,
                    justification: q.justification ?? null,
                    sourceUrl: q.sourceUrl ?? null,
                    methodologyVersion: "v2",
                  };
                }).filter((r): r is NonNullable<typeof r> => r !== null);
                if (ecoRows.length > 0) {
                  await tx.measureEcoAssessment.createMany({ data: ecoRows });
                }
              }
            }
          }
        }
      }

      // Pass 2 : restaurer keyMeasureId sur chaque intention
      for (const b of blocs) {
        for (const c of b.chapters) {
          for (const i of c.intentions) {
            if (i.keyMeasureId && i.measures.some((m) => m.id === i.keyMeasureId)) {
              await tx.intention.update({
                where: { id: i.id },
                data: { keyMeasureId: i.keyMeasureId },
              });
            }
          }
        }
      }

      // Pass 3 : supprimer uniquement les nœuds réellement retirés (bottom-up)
      const removedMeasureIds = existingMeasures
        .map((m) => m.id)
        .filter((id) => !nextMeasureIds.has(id));
      if (removedMeasureIds.length > 0) {
        await tx.measure.deleteMany({ where: { id: { in: removedMeasureIds } } });
      }
      const removedIntentionIds = existingIntentions
        .map((i) => i.id)
        .filter((id) => !nextIntentionIds.has(id));
      if (removedIntentionIds.length > 0) {
        await tx.intention.deleteMany({ where: { id: { in: removedIntentionIds } } });
      }
      const removedChapterIds = existingChapters
        .map((c) => c.id)
        .filter((id) => !nextChapterIds.has(id));
      if (removedChapterIds.length > 0) {
        await tx.chapter.deleteMany({ where: { id: { in: removedChapterIds } } });
      }
      const removedBlocIds = existingBlocs
        .map((b) => b.id)
        .filter((id) => !nextBlocIds.has(id));
      if (removedBlocIds.length > 0) {
        await tx.bloc.deleteMany({ where: { id: { in: removedBlocIds } } });
      }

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
          isPublished: Boolean(version.isPublished),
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
        data: {
          versionLabel: label,
          ...(version.isPublished
            ? { publishedVersionId: version.id, publishedAt: new Date() }
            : {}),
        },
      });
    });
  }

  async listVersionSummaries(programId: string) {
    const prisma = getPrisma();
    const rows = await prisma.programVersion.findMany({
      where: { programId },
      orderBy: { versionNumber: "desc" },
      select: {
        id: true,
        programId: true,
        label: true,
        isPublished: true,
        commitMessage: true,
        createdById: true,
        createdAt: true,
      },
    });
    return rows.map((r) => ({
      id: r.id,
      programId: r.programId,
      version: normalizeVersionLabel(r.label),
      isPublished: r.isPublished,
      message: r.commitMessage ?? "",
      createdBy: r.createdById,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async deleteBloc(programId: string, blocId: string): Promise<boolean> {
    const prisma = getPrisma();
    const res = await prisma.bloc.deleteMany({
      where: { id: blocId, programId },
    });
    return res.count > 0;
  }

  async deleteChapter(programId: string, chapterId: string): Promise<boolean> {
    const prisma = getPrisma();
    const res = await prisma.chapter.deleteMany({
      where: { id: chapterId, bloc: { programId } },
    });
    return res.count > 0;
  }

  async deleteIntention(programId: string, intentionId: string): Promise<boolean> {
    const prisma = getPrisma();
    const res = await prisma.intention.deleteMany({
      where: { id: intentionId, chapter: { bloc: { programId } } },
    });
    return res.count > 0;
  }

  async deleteMeasure(programId: string, measureId: string): Promise<boolean> {
    const prisma = getPrisma();
    const res = await prisma.$transaction(async (tx) => {
      await tx.intention.updateMany({
        where: { keyMeasureId: measureId, chapter: { bloc: { programId } } },
        data: { keyMeasureId: null },
      });
      return tx.measure.deleteMany({
        where: { id: measureId, intention: { chapter: { bloc: { programId } } } },
      });
    });
    return res.count > 0;
  }

  async batchUpdateMeasures(
    programId: string,
    updates: Array<{ measureId: string; patch: MeasurePatch }>,
  ): Promise<number> {
    if (updates.length === 0) return 0;
    const prisma = getPrisma();
    const ids = updates.map((u) => u.measureId);
    const existing = await prisma.measure.findMany({
      where: {
        id: { in: ids },
        intention: { chapter: { bloc: { programId } } },
      },
      select: { id: true, legacyCosting: true },
    });
    const byId = new Map(existing.map((e) => [e.id, e]));
    let updatedCount = 0;

    await prisma.$transaction(
      async (tx) => {
        for (const { measureId, patch } of updates) {
          const cur = byId.get(measureId);
          if (!cur) continue;
          const mergedLegacy = mergeLegacyWithMacroV3(
            cur.legacyCosting,
            patch.costing,
            patch.budgetV2,
          );
          await tx.measure.update({
            where: { id: measureId },
            data: {
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.body !== undefined ? { body: patch.body } : {}),
              ...(patch.status !== undefined ? { status: patch.status } : {}),
              ...(mergedLegacy !== undefined
                ? { legacyCosting: toJsonInput(mergedLegacy) }
                : {}),
              ...(patch.budgetV2 !== undefined
                ? toDbBudgetColumns(patch.budgetV2)
                : {}),
              ...(patch.ecologieV2 !== undefined
                ? toDbPhysicalColumns(patch.ecologieV2.physical)
                : {}),
              ...(patch.sources !== undefined
                ? { sources: toJsonInput(patch.sources) }
                : {}),
              revision: { increment: 1 },
            },
          });
          if (patch.ecologieV2 !== undefined) {
            await tx.measureEcoAssessment.deleteMany({ where: { measureId } });
            const ecoRows = BUDGET_VERT_AXES.map((axis) => {
              const q = patch.ecologieV2?.axes[axis];
              if (!q || (q.state === "neutre" && !q.justification && !q.sourceUrl)) {
                return null;
              }
              return {
                measureId,
                axis,
                state: q.state,
                justification: q.justification ?? null,
                sourceUrl: q.sourceUrl ?? null,
                methodologyVersion: "v2",
              };
            }).filter((r): r is NonNullable<typeof r> => r !== null);
            if (ecoRows.length > 0) {
              await tx.measureEcoAssessment.createMany({ data: ecoRows });
            }
          }
          updatedCount++;
        }
      },
      { timeout: 60_000 },
    );
    return updatedCount;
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
        isPublished: r.isPublished,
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
      isPublished: r.isPublished,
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
      overrides[o.measureId] = mapDbCitizenOverride(o);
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
        overrides[o.measureId] = mapDbCitizenOverride(o);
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
                    ? Prisma.DbNull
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
                ...(ov.v2?.budget ? toDbCitizenBudgetColumns(ov.v2.budget) : {}),
                ecoClimatAttenuation: ov.v2?.axes?.climat_attenuation?.state ?? null,
                ecoClimatAdaptation: ov.v2?.axes?.climat_adaptation?.state ?? null,
                ecoEau: ov.v2?.axes?.eau?.state ?? null,
                ecoEconomieCirculaire: ov.v2?.axes?.economie_circulaire?.state ?? null,
                ecoPollutions: ov.v2?.axes?.pollutions?.state ?? null,
                ecoBiodiversiteSols: ov.v2?.axes?.biodiversite_sols?.state ?? null,
                co2TonnesPerYear: ov.v2?.physical?.co2TonnesPerYear ?? null,
                solsHa: ov.v2?.physical?.solsHectares ?? null,
                eauMm3PerYear: ov.v2?.physical?.eauMillionM3PerYear ?? null,
                note: ov.v2?.rationale ?? null,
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

  // ── Organisations / Partis (Sprint 2) ─────────────────────────────────────

  async createOrganization(input: {
    name: string;
    slug: string;
    description?: string;
    websiteUrl?: string;
    adminUserId: string;
  }): Promise<Organization> {
    const prisma = getPrisma();
    const org = await prisma.organization.create({
      data: {
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
        websiteUrl: input.websiteUrl ?? null,
        members: {
          create: { userId: input.adminUserId, role: "admin" },
        },
      },
    });
    return {
      id: org.id,
      slug: org.slug,
      name: org.name,
      ...(org.description ? { description: org.description } : {}),
      ...(org.logoUrl ? { logoUrl: org.logoUrl } : {}),
      ...(org.websiteUrl ? { websiteUrl: org.websiteUrl } : {}),
      verified: org.verified,
      createdAt: org.createdAt.toISOString(),
    };
  }

  async getOrganizationBySlug(slug: string): Promise<Organization | null> {
    const prisma = getPrisma();
    const org = await prisma.organization.findUnique({ where: { slug } });
    if (!org) return null;
    return {
      id: org.id,
      slug: org.slug,
      name: org.name,
      ...(org.description ? { description: org.description } : {}),
      ...(org.logoUrl ? { logoUrl: org.logoUrl } : {}),
      ...(org.websiteUrl ? { websiteUrl: org.websiteUrl } : {}),
      verified: org.verified,
      createdAt: org.createdAt.toISOString(),
    };
  }

  async getOrganizationById(id: string): Promise<Organization | null> {
    const prisma = getPrisma();
    const org = await prisma.organization.findUnique({ where: { id } });
    if (!org) return null;
    return {
      id: org.id,
      slug: org.slug,
      name: org.name,
      ...(org.description ? { description: org.description } : {}),
      ...(org.logoUrl ? { logoUrl: org.logoUrl } : {}),
      ...(org.websiteUrl ? { websiteUrl: org.websiteUrl } : {}),
      verified: org.verified,
      createdAt: org.createdAt.toISOString(),
    };
  }

  async listUserOrganizations(
    userId: string,
  ): Promise<(Organization & { myRole: OrganizationRole })[]> {
    const prisma = getPrisma();
    const rows = await prisma.organizationMember.findMany({
      where: { userId },
      include: { organization: true },
      orderBy: { joinedAt: "desc" },
    });
    return rows.map((r) => ({
      id: r.organization.id,
      slug: r.organization.slug,
      name: r.organization.name,
      ...(r.organization.description ? { description: r.organization.description } : {}),
      ...(r.organization.logoUrl ? { logoUrl: r.organization.logoUrl } : {}),
      ...(r.organization.websiteUrl ? { websiteUrl: r.organization.websiteUrl } : {}),
      verified: r.organization.verified,
      createdAt: r.organization.createdAt.toISOString(),
      myRole: r.role as OrganizationRole,
    }));
  }

  async listOrganizationMembers(organizationId: string): Promise<OrganizationMember[]> {
    const prisma = getPrisma();
    const rows = await prisma.organizationMember.findMany({
      where: { organizationId },
      orderBy: { joinedAt: "asc" },
    });
    return rows.map((r) => ({
      organizationId: r.organizationId,
      userId: r.userId,
      role: r.role as OrganizationRole,
      joinedAt: r.joinedAt.toISOString(),
    }));
  }

  async listOrganizationPrograms(
    organizationId: string,
    includePrivate: boolean,
  ): Promise<Program[]> {
    const prisma = getPrisma();
    const rows = await prisma.program.findMany({
      where: {
        organizationId,
        ...(includePrivate ? {} : { visibility: "public" }),
      },
      orderBy: { updatedAt: "desc" },
      include: PROGRAM_TREE_INCLUDE,
    });
    return rows.map(mapProgram);
  }

  async getOrganizationRole(
    organizationId: string,
    userId: string,
  ): Promise<OrganizationRole | null> {
    const prisma = getPrisma();
    const r = await prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    return r ? (r.role as OrganizationRole) : null;
  }

  // ── Référents par Bloc (Commissions) ──────────────────────────────────────

  async listBlocReferents(programId: string): Promise<Record<string, string[]>> {
    const prisma = getPrisma();
    const rows = await prisma.blocReferent.findMany({
      where: { bloc: { programId } },
    });
    const map: Record<string, string[]> = {};
    for (const r of rows) {
      if (!map[r.blocId]) map[r.blocId] = [];
      map[r.blocId].push(r.userId);
    }
    return map;
  }

  async setBlocReferents(blocId: string, userIds: string[]): Promise<void> {
    const prisma = getPrisma();
    const unique = Array.from(new Set(userIds));
    await prisma.$transaction(async (tx) => {
      await tx.blocReferent.deleteMany({ where: { blocId } });
      if (unique.length > 0) {
        await tx.blocReferent.createMany({
          data: unique.map((userId) => ({ blocId, userId })),
          skipDuplicates: true,
        });
      }
    });
  }

  async getUserScopedBlocIds(programId: string, userId: string): Promise<string[]> {
    const prisma = getPrisma();
    const rows = await prisma.blocReferent.findMany({
      where: { userId, bloc: { programId } },
      select: { blocId: true },
    });
    return rows.map((r) => r.blocId);
  }

  // ── Liens d'invitation (/rejoindre/[code]) ────────────────────────────────

  async createInvitationLink(input: {
    programId: string;
    role: Role;
    scopedBlocIds: string[];
    createdById: string;
    expiresAt: Date;
    maxUses?: number | null;
  }): Promise<InvitationLink> {
    const prisma = getPrisma();
    const code = randomBytes(18).toString("base64url");
    const row = await prisma.invitationLink.create({
      data: {
        code,
        scope: "program",
        programId: input.programId,
        programRole: input.role,
        scopedBlocIds: input.role === "referent" ? input.scopedBlocIds : [],
        createdById: input.createdById,
        expiresAt: input.expiresAt,
        maxUses: input.maxUses ?? null,
      },
    });
    return {
      id: row.id,
      code: row.code,
      scope: row.scope,
      ...(row.organizationId ? { organizationId: row.organizationId } : {}),
      ...(row.programId ? { programId: row.programId } : {}),
      ...(row.organizationRole
        ? { organizationRole: row.organizationRole as OrganizationRole }
        : {}),
      ...(row.programRole ? { programRole: mapDomainRole(row.programRole) } : {}),
      scopedBlocIds: row.scopedBlocIds,
      createdById: row.createdById,
      expiresAt: row.expiresAt.toISOString(),
      maxUses: row.maxUses,
      useCount: row.useCount,
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async getInvitationLinkByCode(code: string): Promise<InvitationLink | null> {
    const prisma = getPrisma();
    const row = await prisma.invitationLink.findUnique({ where: { code } });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      scope: row.scope,
      ...(row.organizationId ? { organizationId: row.organizationId } : {}),
      ...(row.programId ? { programId: row.programId } : {}),
      ...(row.organizationRole
        ? { organizationRole: row.organizationRole as OrganizationRole }
        : {}),
      ...(row.programRole ? { programRole: mapDomainRole(row.programRole) } : {}),
      scopedBlocIds: row.scopedBlocIds,
      createdById: row.createdById,
      expiresAt: row.expiresAt.toISOString(),
      maxUses: row.maxUses,
      useCount: row.useCount,
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listProgramInvitationLinks(programId: string): Promise<InvitationLink[]> {
    const prisma = getPrisma();
    const rows = await prisma.invitationLink.findMany({
      where: { programId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      scope: row.scope,
      ...(row.programId ? { programId: row.programId } : {}),
      ...(row.programRole ? { programRole: mapDomainRole(row.programRole) } : {}),
      scopedBlocIds: row.scopedBlocIds,
      createdById: row.createdById,
      expiresAt: row.expiresAt.toISOString(),
      maxUses: row.maxUses,
      useCount: row.useCount,
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async revokeInvitationLink(id: string, programId: string): Promise<void> {
    const prisma = getPrisma();
    await prisma.invitationLink.updateMany({
      where: { id, programId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async redeemInvitationLink(
    code: string,
    userId: string,
  ): Promise<
    { ok: true; programId: string; programSlug: string } | { ok: false; error: string }
  > {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const link = await tx.invitationLink.findUnique({
        where: { code },
        include: { program: { select: { id: true, slug: true, title: true } } },
      });
      if (!link || !link.programId || !link.program) {
        return { ok: false as const, error: "Lien d'invitation introuvable." };
      }
      if (link.revokedAt) {
        return { ok: false as const, error: "Ce lien d'invitation a été révoqué." };
      }
      if (link.expiresAt.getTime() < Date.now()) {
        return { ok: false as const, error: "Ce lien d'invitation a expiré." };
      }
      if (link.maxUses !== null && link.useCount >= link.maxUses) {
        return {
          ok: false as const,
          error: "Nombre maximal d'utilisations atteint pour ce lien.",
        };
      }

      const grantedRole = mapDomainRole(link.programRole ?? "contributeur");
      const existing = await tx.programMember.findUnique({
        where: { programId_userId: { programId: link.programId, userId } },
      });

      // Ne jamais rétrograder un rôle existant supérieur
      if (!existing) {
        await tx.programMember.create({
          data: { programId: link.programId, userId, role: grantedRole },
        });
      } else if (ROLE_RANK[grantedRole] < ROLE_RANK[mapDomainRole(existing.role)]) {
        await tx.programMember.update({
          where: { programId_userId: { programId: link.programId, userId } },
          data: { role: grantedRole },
        });
      }

      if (grantedRole === "referent" && link.scopedBlocIds.length > 0) {
        const validBlocs = await tx.bloc.findMany({
          where: { programId: link.programId, id: { in: link.scopedBlocIds } },
          select: { id: true },
        });
        if (validBlocs.length > 0) {
          await tx.blocReferent.createMany({
            data: validBlocs.map((b) => ({ blocId: b.id, userId })),
            skipDuplicates: true,
          });
        }
      }

      await tx.invitationLink.update({
        where: { id: link.id },
        data: { useCount: { increment: 1 } },
      });

      if (link.createdById !== userId) {
        await tx.notification.create({
          data: {
            userId: link.createdById,
            actorId: userId,
            programId: link.programId,
            type: "invitation_acceptee",
            title: `Nouveau membre via lien d'invitation (${link.program.title})`,
            linkUrl: `/editeur/${link.programId}/communaute`,
          },
        });
      }

      return {
        ok: true as const,
        programId: link.program.id,
        programSlug: link.program.slug,
      };
    });
  }

  // ── Forum & Débats contextuels (2 niveaux) ────────────────────────────────

  async listThreads(
    programId: string,
    opts: { includeInternal: boolean; targetType?: ThreadTargetType; targetId?: string },
  ): Promise<Thread[]> {
    const prisma = getPrisma();
    const rows = await prisma.thread.findMany({
      where: {
        programId,
        ...(opts.includeInternal ? {} : { scope: "public" }),
        ...(opts.targetType ? { targetType: opts.targetType } : {}),
        ...(opts.targetId ? { targetId: opts.targetId } : {}),
      },
      orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
      include: { _count: { select: { comments: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      programId: r.programId,
      authorId: r.authorId,
      title: r.title,
      body: r.body,
      targetType: r.targetType as ThreadTargetType | null,
      targetId: r.targetId,
      scope: r.scope as ThreadScope,
      status: r.status as ThreadStatus,
      pinned: r.pinned,
      resolvedById: r.resolvedById,
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      convertedPropositionId: r.convertedPropositionId,
      commentCount: r._count.comments,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async countThreadsByTarget(
    programId: string,
    includeInternal: boolean,
  ): Promise<Record<string, number>> {
    const prisma = getPrisma();
    const groups = await prisma.thread.groupBy({
      by: ["targetId"],
      where: {
        programId,
        targetId: { not: null },
        ...(includeInternal ? {} : { scope: "public" }),
      },
      _count: { _all: true },
    });
    const out: Record<string, number> = {};
    for (const g of groups) {
      if (g.targetId) out[g.targetId] = g._count._all;
    }
    return out;
  }

  async getThread(id: string): Promise<Thread | null> {
    const prisma = getPrisma();
    const r = await prisma.thread.findUnique({
      where: { id },
      include: { _count: { select: { comments: true } } },
    });
    if (!r) return null;
    return {
      id: r.id,
      programId: r.programId,
      authorId: r.authorId,
      title: r.title,
      body: r.body,
      targetType: r.targetType as ThreadTargetType | null,
      targetId: r.targetId,
      scope: r.scope as ThreadScope,
      status: r.status as ThreadStatus,
      pinned: r.pinned,
      resolvedById: r.resolvedById,
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      convertedPropositionId: r.convertedPropositionId,
      commentCount: r._count.comments,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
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
    const prisma = getPrisma();
    const hasTarget = Boolean(input.targetType && input.targetId);
    const r = await prisma.thread.create({
      data: {
        programId: input.programId,
        authorId: input.authorId,
        title: input.title,
        body: input.body,
        scope: input.scope,
        targetType: hasTarget ? input.targetType! : null,
        targetId: hasTarget ? input.targetId! : null,
      },
    });
    return {
      id: r.id,
      programId: r.programId,
      authorId: r.authorId,
      title: r.title,
      body: r.body,
      targetType: r.targetType as ThreadTargetType | null,
      targetId: r.targetId,
      scope: r.scope as ThreadScope,
      status: r.status as ThreadStatus,
      pinned: r.pinned,
      resolvedById: r.resolvedById,
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      convertedPropositionId: r.convertedPropositionId,
      commentCount: 0,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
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
    const prisma = getPrisma();
    await prisma.thread.update({
      where: { id },
      data: {
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
        ...(patch.status === "resolu"
          ? { resolvedAt: new Date(), resolvedById: patch.resolvedById ?? null }
          : patch.status === "ouvert"
            ? { resolvedAt: null, resolvedById: null }
            : {}),
        ...(patch.convertedPropositionId !== undefined
          ? { convertedPropositionId: patch.convertedPropositionId }
          : {}),
      },
    });
  }

  async listComments(threadId: string): Promise<ThreadComment[]> {
    const prisma = getPrisma();
    const rows = await prisma.comment.findMany({
      where: { threadId },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((c) => ({
      id: c.id,
      threadId: c.threadId,
      authorId: c.authorId,
      parentId: c.parentId,
      body: c.body,
      isModerated: c.isModerated,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }));
  }

  async createComment(input: {
    threadId: string;
    authorId: string;
    parentId?: string | null;
    body: string;
  }): Promise<ThreadComment> {
    const prisma = getPrisma();
    const c = await prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: {
          threadId: input.threadId,
          authorId: input.authorId,
          parentId: input.parentId ?? null,
          body: input.body,
        },
      });
      await tx.thread.update({
        where: { id: input.threadId },
        data: { updatedAt: new Date() },
      });
      return created;
    });
    return {
      id: c.id,
      threadId: c.threadId,
      authorId: c.authorId,
      parentId: c.parentId,
      body: c.body,
      isModerated: c.isModerated,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    };
  }

  async moderateComment(
    threadId: string,
    commentId: string,
    isModerated: boolean,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.comment.updateMany({
      where: { id: commentId, threadId },
      data: { isModerated },
    });
  }

  // ── Notifications in-app ──────────────────────────────────────────────────

  async createNotification(input: {
    userId: string;
    actorId?: string | null;
    programId?: string | null;
    type: NotificationType;
    title: string;
    body?: string | null;
    linkUrl?: string | null;
  }): Promise<void> {
    const prisma = getPrisma();
    await prisma.notification.create({
      data: {
        userId: input.userId,
        actorId: input.actorId ?? null,
        programId: input.programId ?? null,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        linkUrl: input.linkUrl ?? null,
      },
    });
  }

  async listNotifications(
    userId: string,
    limit = 40,
  ): Promise<NotificationItem[]> {
    const prisma = getPrisma();
    const rows = await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows.map((n) => ({
      id: n.id,
      userId: n.userId,
      actorId: n.actorId,
      programId: n.programId,
      type: n.type as NotificationType,
      title: n.title,
      body: n.body,
      linkUrl: n.linkUrl,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    }));
  }

  async countUnreadNotifications(userId: string): Promise<number> {
    const prisma = getPrisma();
    return prisma.notification.count({
      where: { userId, readAt: null },
    });
  }

  async markNotificationRead(
    notificationId: string,
    userId: string,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.notification.updateMany({
      where: { id: notificationId, userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    const prisma = getPrisma();
    await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  // ── Liens entre mesures (Sprint 3) ────────────────────────────────────────

  async addMeasureRelation(input: {
    programId: string;
    sourceMeasureId: string;
    targetMeasureId: string;
    type: MeasureRelationType;
    note?: string;
  }): Promise<MeasureRelationItem> {
    const prisma = getPrisma();
    const [src, tgt] = await Promise.all([
      prisma.measure.findFirst({
        where: {
          id: input.sourceMeasureId,
          intention: { chapter: { bloc: { programId: input.programId } } },
        },
        select: { id: true },
      }),
      prisma.measure.findFirst({
        where: {
          id: input.targetMeasureId,
          intention: { chapter: { bloc: { programId: input.programId } } },
        },
        select: { id: true },
      }),
    ]);
    if (!src || !tgt) {
      throw new Error("Les deux mesures doivent appartenir au même programme.");
    }
    const row = await prisma.measureRelation.upsert({
      where: {
        sourceMeasureId_targetMeasureId_type: {
          sourceMeasureId: input.sourceMeasureId,
          targetMeasureId: input.targetMeasureId,
          type: input.type,
        },
      },
      create: {
        sourceMeasureId: input.sourceMeasureId,
        targetMeasureId: input.targetMeasureId,
        type: input.type,
        note: input.note ?? null,
      },
      update: { note: input.note ?? null },
    });
    return {
      id: row.id,
      sourceMeasureId: row.sourceMeasureId,
      targetMeasureId: row.targetMeasureId,
      type: row.type as MeasureRelationType,
      ...(row.note ? { note: row.note } : {}),
    };
  }

  async removeMeasureRelation(programId: string, relationId: string): Promise<void> {
    const prisma = getPrisma();
    await prisma.measureRelation.deleteMany({
      where: {
        id: relationId,
        sourceMeasure: {
          intention: { chapter: { bloc: { programId } } },
        },
      },
    });
  }

  // ── Publication, Embargo, Étoiles, Forks, Premiers jours & Attestations (Sprint 4) ──

  async publishVersion(
    programId: string,
    versionId: string,
    makePublic = false,
  ): Promise<void> {
    const prisma = getPrisma();
    const ver = await prisma.programVersion.findFirst({
      where: { id: versionId, programId },
      select: { id: true },
    });
    if (!ver) throw new Error("Version introuvable sur ce programme.");
    await prisma.$transaction(async (tx) => {
      await tx.programVersion.updateMany({
        where: { programId, isPublished: true },
        data: { isPublished: false },
      });
      await tx.programVersion.update({
        where: { id: versionId },
        data: { isPublished: true },
      });
      await tx.program.update({
        where: { id: programId },
        data: {
          publishedVersionId: versionId,
          publishedAt: new Date(),
          ...(makePublic ? { visibility: "public" } : {}),
        },
      });
    });
  }

  async generatePreviewToken(
    programId: string,
    ttlHours = 72,
  ): Promise<{ token: string; expiresAt: string }> {
    const prisma = getPrisma();
    const token = createRawPreviewToken();
    const hash = hashPreviewToken(token);
    const clampedHours = Math.max(1, Math.min(24 * 30, Math.round(ttlHours)));
    const expiresAt = new Date(Date.now() + clampedHours * 3600 * 1000);
    await prisma.program.update({
      where: { id: programId },
      data: {
        previewTokenHash: hash,
        previewTokenExpiresAt: expiresAt,
      },
    });
    return { token, expiresAt: expiresAt.toISOString() };
  }

  async revokePreviewToken(programId: string): Promise<void> {
    const prisma = getPrisma();
    await prisma.program.update({
      where: { id: programId },
      data: {
        previewTokenHash: null,
        previewTokenExpiresAt: null,
      },
    });
  }

  async verifyPreviewToken(programId: string, rawToken: string): Promise<boolean> {
    const prisma = getPrisma();
    const row = await prisma.program.findUnique({
      where: { id: programId },
      select: { previewTokenHash: true, previewTokenExpiresAt: true },
    });
    if (!row) return false;
    return verifyPreviewTokenHash(rawToken, row.previewTokenHash, row.previewTokenExpiresAt);
  }

  async toggleStar(
    userId: string,
    targetType: "program" | "measure",
    targetId: string,
  ): Promise<{ starred: boolean; count: number }> {
    const prisma = getPrisma();
    return prisma.$transaction(async (tx) => {
      const existing = await tx.star.findUnique({
        where: {
          userId_targetType_targetId: { userId, targetType, targetId },
        },
      });

      let starred: boolean;
      if (existing) {
        await tx.star.delete({ where: { id: existing.id } });
        starred = false;
      } else {
        await tx.star.create({
          data: { userId, targetType, targetId },
        });
        starred = true;
      }

      const delta = starred ? 1 : -1;
      if (targetType === "program") {
        const cur = await tx.program.findUnique({
          where: { id: targetId },
          select: { starsCount: true },
        });
        const nextCount = Math.max(0, (cur?.starsCount ?? 0) + delta);
        await tx.program.update({
          where: { id: targetId },
          data: { starsCount: nextCount },
        });
        return { starred, count: nextCount };
      } else {
        const cur = await tx.measure.findUnique({
          where: { id: targetId },
          select: { starsCount: true },
        });
        const nextCount = Math.max(0, (cur?.starsCount ?? 0) + delta);
        await tx.measure.update({
          where: { id: targetId },
          data: { starsCount: nextCount },
        });
        return { starred, count: nextCount };
      }
    });
  }

  async listUserStarredIds(
    userId: string,
    targetType: "program" | "measure",
    targetIds: string[],
  ): Promise<string[]> {
    if (targetIds.length === 0) return [];
    const prisma = getPrisma();
    const rows = await prisma.star.findMany({
      where: {
        userId,
        targetType,
        targetId: { in: targetIds },
      },
      select: { targetId: true },
    });
    return rows.map((r) => r.targetId);
  }

  async forkProgram(
    sourceProgramId: string,
    newOwnerId: string,
    newTitle?: string,
  ): Promise<Program> {
    const source = await this.getProgramById(sourceProgramId);
    if (!source) throw new Error("Programme source introuvable.");

    const suffix = randomBytes(3).toString("hex");
    const newId = `prog-${randomUUID().slice(0, 12)}`;
    const baseSlug = source.slug.replace(/[^a-z0-9-]/gi, "-").slice(0, 48);
    const newSlug = `${baseSlug}-fork-${suffix}`;
    const srcMeta = { slug: source.slug, programTitle: source.title };
    const clonedBlocs = source.blocs.map((b) => cloneBloc(b, srcMeta));

    const forked: Program = {
      id: newId,
      slug: newSlug,
      title: newTitle?.trim() || `${source.title} (fork)`,
      ownerId: newOwnerId,
      visibility: "prive",
      version: "0.1",
      avantPropos: source.avantPropos,
      resume: source.resume,
      stars: 0,
      forks: 0,
      forkedFrom: source.id,
      blocs: clonedBlocs,
      ...(source.macroBudget ? { macroBudget: source.macroBudget } : {}),
    };

    await this.createProgram(forked, newOwnerId);
    const prisma = getPrisma();
    await prisma.program.update({
      where: { id: source.id },
      data: { forksCount: { increment: 1 } },
    });
    return forked;
  }

  async savePremiersJours(
    programId: string,
    items: { measureId: string; phase: DomainPJPhase; vehicule: string }[],
  ): Promise<void> {
    const prisma = getPrisma();
    // Vérifie que tous les measureIds appartiennent bien à ce programme
    const ids = Array.from(new Set(items.map((i) => i.measureId)));
    const validMeasures =
      ids.length > 0
        ? await prisma.measure.findMany({
            where: {
              id: { in: ids },
              intention: { chapter: { bloc: { programId } } },
            },
            select: { id: true },
          })
        : [];
    const validSet = new Set(validMeasures.map((m) => m.id));

    await prisma.$transaction(async (tx) => {
      await tx.premiersJoursEntry.deleteMany({ where: { programId } });
      let order = 0;
      for (const item of items) {
        if (!validSet.has(item.measureId)) continue;
        await tx.premiersJoursEntry.create({
          data: {
            programId,
            measureId: item.measureId,
            phase: toDbPJPhase(item.phase),
            vehicule: item.vehicule.trim() || "Décret",
            order: order++,
          },
        });
      }
    });
  }

  async listAttestations(
    programId: string,
    opts?: { targetType?: AttestationTargetType; targetId?: string },
  ): Promise<AttestationRecord[]> {
    const prisma = getPrisma();
    const rows = await prisma.attestation.findMany({
      where: {
        programId,
        ...(opts?.targetType ? { targetType: opts.targetType } : {}),
        ...(opts?.targetId ? { targetId: opts.targetId } : {}),
      },
      include: {
        auditor: { select: { name: true, badge: true, verified: true } },
        programVersion: { select: { label: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    return rows.map((r) => ({
      id: r.id,
      programId: r.programId,
      programVersionId: r.programVersionId,
      versionLabel: normalizeVersionLabel(r.programVersion.label),
      auditorId: r.auditorId,
      auditorName: r.auditor.name,
      auditorBadge: r.auditor.badge as Badge,
      auditorVerified: r.auditor.verified,
      targetType: r.targetType as AttestationTargetType,
      targetId: r.targetId,
      aspect: r.aspect as AttestationAspect,
      stance: r.stance as AttestationStance,
      methodologyVersion: r.methodologyVersion,
      rationale: r.rationale,
      sources: Array.isArray(r.sources) ? (asJson<Source[]>(r.sources) ?? []) : [],
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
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
    const prisma = getPrisma();
    let versionId = input.programVersionId;

    if (!versionId) {
      const prog = await prisma.program.findUnique({
        where: { id: input.programId },
        select: {
          publishedVersionId: true,
          versionLabel: true,
          ownerId: true,
          versions: {
            orderBy: { versionNumber: "desc" },
            take: 1,
            select: { id: true },
          },
        },
      });
      if (!prog) throw new Error("Programme introuvable.");
      versionId = prog.publishedVersionId ?? prog.versions[0]?.id;
      if (!versionId) {
        const full = await this.getProgramById(input.programId);
        const snapId = randomUUID();
        await this.commitVersion({
          id: snapId,
          programId: input.programId,
          version: full?.version ?? "0.1",
          blocs: full?.blocs ?? [],
          avantPropos: full?.avantPropos ?? "",
          macroBudget: full?.macroBudget,
          message: "Snapshot automatique (attestation d'audit)",
          createdBy: prog.ownerId,
          createdAt: new Date().toISOString(),
        });
        versionId = snapId;
      }
    }

    const row = await prisma.attestation.upsert({
      where: {
        auditorId_programVersionId_targetType_targetId_aspect: {
          auditorId: input.auditorId,
          programVersionId: versionId,
          targetType: input.targetType,
          targetId: input.targetId,
          aspect: input.aspect,
        },
      },
      create: {
        programId: input.programId,
        programVersionId: versionId,
        auditorId: input.auditorId,
        targetType: input.targetType,
        targetId: input.targetId,
        aspect: input.aspect,
        stance: input.stance,
        methodologyVersion: "v2",
        rationale: input.rationale,
        sources: toJsonInput(input.sources ?? []),
      },
      update: {
        stance: input.stance,
        rationale: input.rationale,
        sources: toJsonInput(input.sources ?? []),
      },
      include: {
        auditor: { select: { name: true, badge: true, verified: true } },
        programVersion: { select: { label: true } },
      },
    });

    return {
      id: row.id,
      programId: row.programId,
      programVersionId: row.programVersionId,
      versionLabel: normalizeVersionLabel(row.programVersion.label),
      auditorId: row.auditorId,
      auditorName: row.auditor.name,
      auditorBadge: row.auditor.badge as Badge,
      auditorVerified: row.auditor.verified,
      targetType: row.targetType as AttestationTargetType,
      targetId: row.targetId,
      aspect: row.aspect as AttestationAspect,
      stance: row.stance as AttestationStance,
      methodologyVersion: row.methodologyVersion,
      rationale: row.rationale,
      sources: Array.isArray(row.sources) ? (asJson<Source[]>(row.sources) ?? []) : [],
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async deleteAttestation(
    programId: string,
    attestationId: string,
    userId: string,
  ): Promise<void> {
    const prisma = getPrisma();
    await prisma.attestation.deleteMany({
      where: {
        id: attestationId,
        programId,
        auditorId: userId,
      },
    });
  }

  // ── Jetons API personnels (REST API v1) ───────────────────────────────────

  async createApiToken(input: {
    userId: string;
    name: string;
    prefix: string;
    tokenHash: string;
    expiresAt?: Date | null;
  }) {
    const prisma = getPrisma();
    const row = await prisma.apiToken.create({
      data: {
        userId: input.userId,
        name: input.name,
        prefix: input.prefix,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt ?? null,
      },
    });
    return {
      id: row.id,
      userId: row.userId,
      name: row.name,
      prefix: row.prefix,
      lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listApiTokens(userId: string) {
    const prisma = getPrisma();
    const rows = await prisma.apiToken.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      name: row.name,
      prefix: row.prefix,
      lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async resolveApiTokenUser(tokenHash: string): Promise<User | null> {
    const prisma = getPrisma();
    const row = await prisma.apiToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!row || row.revokedAt) return null;
    if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) return null;

    // Mise à jour non-bloquante de la date de dernière utilisation
    prisma.apiToken
      .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
      .catch(() => {});

    return mapUser(row.user);
  }

  async revokeApiToken(tokenId: string, userId: string): Promise<void> {
    const prisma = getPrisma();
    await prisma.apiToken.updateMany({
      where: { id: tokenId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

// ── Helpers de mapping v2 (Budget structuré & Budget Vert) ──────────────────

function toNum(d: Prisma.Decimal | null | undefined): number | undefined {
  if (d === null || d === undefined) return undefined;
  const n = Number(d);
  return Number.isFinite(n) ? n : undefined;
}

function toDbBudgetColumns(b: MeasureBudgetV2) {
  if (b.status === "chiffre") {
    return {
      budgetStatus: "chiffre" as const,
      budgetKind: b.kind,
      budgetAmountEur: b.amountEur,
      budgetMinEur: b.minEur ?? null,
      budgetMaxEur: b.maxEur ?? null,
      budgetDisplayUnit: toDbBudgetUnit(b.displayUnit),
      budgetHorizon: b.horizon,
      budgetYearOffset: b.horizon === "ponctuel" ? (b.yearOffset ?? 1) : null,
      budgetNote: b.note ?? null,
    };
  }
  return {
    budgetStatus: b.status,
    budgetKind: null,
    budgetAmountEur: null,
    budgetMinEur: null,
    budgetMaxEur: null,
    budgetDisplayUnit: null,
    budgetHorizon: null,
    budgetYearOffset: null,
    budgetNote: b.note ?? null,
  };
}

/** Colonnes valides du modèle Prisma `CitizenMeasureOverride` (pas de min/max/budgetNote). */
function toDbCitizenBudgetColumns(b: MeasureBudgetV2) {
  if (b.status === "chiffre") {
    return {
      budgetStatus: "chiffre" as const,
      budgetKind: b.kind,
      budgetAmountEur: b.amountEur,
      budgetDisplayUnit: toDbBudgetUnit(b.displayUnit),
      budgetHorizon: b.horizon,
      budgetYearOffset: b.horizon === "ponctuel" ? (b.yearOffset ?? 1) : null,
    };
  }
  return {
    budgetStatus: b.status,
    budgetKind: null,
    budgetAmountEur: null,
    budgetDisplayUnit: null,
    budgetHorizon: null,
    budgetYearOffset: null,
  };
}

function toDbPhysicalColumns(p?: PhysicalEcologyV2) {
  return {
    co2TonnesPerYear: p?.co2TonnesPerYear ?? null,
    co2SourceUrl: p?.co2SourceUrl ?? null,
    solsHa: p?.solsHectares ?? null,
    solsSourceUrl: p?.solsSourceUrl ?? null,
    eauMm3PerYear: p?.eauMillionM3PerYear ?? null,
    eauSourceUrl: p?.eauSourceUrl ?? null,
  };
}

function mergeLegacyWithMacroV3(
  existingLegacy: unknown,
  nextCosting: Partial<IndicativeCosting> | undefined,
  budgetV2: MeasureBudgetV2 | undefined,
): Record<string, unknown> | undefined {
  const hasMacroV3 =
    budgetV2?.status === "chiffre" &&
    (budgetV2.macroChannel !== undefined ||
      budgetV2.sphere !== undefined ||
      budgetV2.rampUp !== undefined);
  if (!nextCosting && budgetV2 === undefined) return undefined;
  const base =
    (existingLegacy && typeof existingLegacy === "object"
      ? { ...(existingLegacy as Record<string, unknown>) }
      : { ...DEFAULT_COSTING }) as Record<string, unknown>;
  if (nextCosting) {
    Object.assign(base, nextCosting);
  }
  if (budgetV2 !== undefined) {
    if (hasMacroV3 && budgetV2.status === "chiffre") {
      base._macroV3 = {
        ...(budgetV2.macroChannel ? { macroChannel: budgetV2.macroChannel } : {}),
        ...(budgetV2.sphere ? { sphere: budgetV2.sphere } : {}),
        ...(budgetV2.rampUp ? { rampUp: budgetV2.rampUp } : {}),
      };
    } else {
      delete base._macroV3;
    }
  }
  return base;
}

function mapDbMeasureBudgetV2(m: {
  budgetStatus: string;
  budgetAmountEur: Prisma.Decimal | null;
  budgetMinEur: Prisma.Decimal | null;
  budgetMaxEur: Prisma.Decimal | null;
  budgetDisplayUnit: string | null;
  budgetKind: string | null;
  budgetHorizon: string | null;
  budgetYearOffset: number | null;
  budgetNote: string | null;
  legacyCosting?: unknown;
}): MeasureBudgetV2 | undefined {
  if (m.budgetStatus === "chiffre" && m.budgetAmountEur !== null) {
    const amountEur = toNum(m.budgetAmountEur);
    if (amountEur === undefined) return undefined;
    const rawMacro =
      m.legacyCosting &&
      typeof m.legacyCosting === "object" &&
      "_macroV3" in (m.legacyCosting as Record<string, unknown>)
        ? ((m.legacyCosting as Record<string, unknown>)._macroV3 as {
            macroChannel?: import("@/lib/chiffrage/v2/types").MacroChannel;
            sphere?: import("@/lib/chiffrage/v2/types").PublicSphere;
            rampUp?: import("@/lib/chiffrage/v2/types").RampUpProfile;
          } | null)
        : null;
    return {
      status: "chiffre",
      kind: (m.budgetKind as BudgetKind) ?? "depense",
      amountEur,
      ...(toNum(m.budgetMinEur) !== undefined ? { minEur: toNum(m.budgetMinEur) } : {}),
      ...(toNum(m.budgetMaxEur) !== undefined ? { maxEur: toNum(m.budgetMaxEur) } : {}),
      displayUnit: fromDbBudgetUnit(m.budgetDisplayUnit),
      horizon: (m.budgetHorizon as BudgetHorizon) ?? "annuel",
      ...(m.budgetYearOffset ? { yearOffset: m.budgetYearOffset as YearOffset } : {}),
      ...(rawMacro?.macroChannel ? { macroChannel: rawMacro.macroChannel } : {}),
      ...(rawMacro?.sphere ? { sphere: rawMacro.sphere } : {}),
      ...(rawMacro?.rampUp ? { rampUp: rawMacro.rampUp } : {}),
      ...(m.budgetNote ? { note: m.budgetNote } : {}),
    };
  }
  if (m.budgetStatus === "sans_impact_budgetaire") {
    return {
      status: "sans_impact_budgetaire",
      ...(m.budgetNote ? { note: m.budgetNote } : {}),
    };
  }
  // Toujours retourner explicitement `non_chiffre` (jamais `undefined`) pour
  // empêcher la résurrection silencieuse d'un ancien montant `legacyCosting`.
  return {
    status: "non_chiffre",
    ...(m.budgetNote ? { note: m.budgetNote } : {}),
  };
}

/** Crée une ligne Measure complète (chiffrage v2, éco v2, _macroV3, SMART, sources, provenance). */
async function createMeasureRowTx(
  tx: Prisma.TransactionClient,
  intentionId: string,
  m: Measure,
  order: number,
): Promise<void> {
  const mergedLegacy =
    mergeLegacyWithMacroV3(
      m.costing ?? DEFAULT_COSTING,
      m.costing ?? DEFAULT_COSTING,
      m.budgetV2,
    ) ?? (m.costing ?? DEFAULT_COSTING);

  await tx.measure.create({
    data: {
      id: m.id,
      intentionId,
      title: m.title,
      body: m.body,
      order,
      status: m.status ?? "idee",
      starsCount: m.stars ?? 0,
      reuses: m.reuses ?? 0,
      legacyCosting: toJsonInput(mergedLegacy),
      ...(m.budgetV2 ? toDbBudgetColumns(m.budgetV2) : {}),
      ...(m.ecologieV2?.physical ? toDbPhysicalColumns(m.ecologieV2.physical) : {}),
      ...(m.smart ? { smartObjective: toJsonInput(m.smart) } : {}),
      ...(m.copiedFrom ? { copiedFromSnapshot: toJsonInput(m.copiedFrom) } : {}),
      sources: toJsonInput(m.sources ?? []),
    },
  });

  if (m.ecologieV2) {
    const ecoRows = BUDGET_VERT_AXES.map((axis) => {
      const q = m.ecologieV2?.axes[axis];
      if (!q || (q.state === "neutre" && !q.justification && !q.sourceUrl)) {
        return null;
      }
      return {
        measureId: m.id,
        axis,
        state: q.state,
        justification: q.justification ?? null,
        sourceUrl: q.sourceUrl ?? null,
        methodologyVersion: "v2",
      };
    }).filter((r): r is NonNullable<typeof r> => r !== null);
    if (ecoRows.length > 0) {
      await tx.measureEcoAssessment.createMany({ data: ecoRows });
    }
  }
}

function mapDbMeasureEcologyV2(m: {
  co2TonnesPerYear: Prisma.Decimal | null;
  co2SourceUrl: string | null;
  solsHa: Prisma.Decimal | null;
  solsSourceUrl: string | null;
  eauMm3PerYear: Prisma.Decimal | null;
  eauSourceUrl: string | null;
  ecoAssessments: Array<{
    axis: string;
    state: string;
    justification: string | null;
    sourceUrl: string | null;
  }>;
}): MeasureEcologyV2 | undefined {
  const axes: Partial<Record<BudgetVertAxisId, AxisQualificationV2>> = {};
  for (const a of m.ecoAssessments) {
    axes[a.axis as BudgetVertAxisId] = {
      state: a.state as BudgetVertState,
      ...(a.justification ? { justification: a.justification } : {}),
      ...(a.sourceUrl ? { sourceUrl: a.sourceUrl } : {}),
    };
  }
  const physical: PhysicalEcologyV2 = {
    ...(toNum(m.co2TonnesPerYear) !== undefined
      ? { co2TonnesPerYear: toNum(m.co2TonnesPerYear) }
      : {}),
    ...(m.co2SourceUrl ? { co2SourceUrl: m.co2SourceUrl } : {}),
    ...(toNum(m.solsHa) !== undefined ? { solsHectares: toNum(m.solsHa) } : {}),
    ...(m.solsSourceUrl ? { solsSourceUrl: m.solsSourceUrl } : {}),
    ...(toNum(m.eauMm3PerYear) !== undefined
      ? { eauMillionM3PerYear: toNum(m.eauMm3PerYear) }
      : {}),
    ...(m.eauSourceUrl ? { eauSourceUrl: m.eauSourceUrl } : {}),
  };
  const hasAxes = Object.keys(axes).length > 0;
  const hasPhys = Object.keys(physical).length > 0;
  if (!hasAxes && !hasPhys) return undefined;
  return {
    axes,
    ...(hasPhys ? { physical } : {}),
  };
}

function mapDbCitizenOverride(o: {
  budgetStatus: string | null;
  budgetAmountEur: Prisma.Decimal | null;
  budgetDisplayUnit: string | null;
  budgetKind: string | null;
  budgetHorizon: string | null;
  budgetYearOffset: number | null;
  ecoClimatAttenuation: string | null;
  ecoClimatAdaptation: string | null;
  ecoEau: string | null;
  ecoEconomieCirculaire: string | null;
  ecoPollutions: string | null;
  ecoBiodiversiteSols: string | null;
  co2TonnesPerYear: Prisma.Decimal | null;
  solsHa: Prisma.Decimal | null;
  eauMm3PerYear: Prisma.Decimal | null;
  note: string | null;
  legacyOverride: Prisma.JsonValue | null;
}): CitizenMeasureOverride {
  const legacy = asJson<CitizenMeasureOverride>(o.legacyOverride) ?? {};
  const v2: CitizenMeasureOverrideV2 = { ...(legacy.v2 ?? {}) };

  if (o.budgetStatus === "chiffre" && o.budgetAmountEur !== null) {
    const amountEur = toNum(o.budgetAmountEur);
    if (amountEur !== undefined) {
      v2.budget = {
        status: "chiffre",
        kind: (o.budgetKind as BudgetKind) ?? "depense",
        amountEur,
        displayUnit: fromDbBudgetUnit(o.budgetDisplayUnit),
        horizon: (o.budgetHorizon as BudgetHorizon) ?? "annuel",
        ...(o.budgetYearOffset ? { yearOffset: o.budgetYearOffset as YearOffset } : {}),
      };
    }
  } else if (o.budgetStatus === "sans_impact_budgetaire") {
    v2.budget = { status: "sans_impact_budgetaire" };
  } else if (o.budgetStatus === "non_chiffre") {
    v2.budget = { status: "non_chiffre" };
  }

  const axes: Partial<Record<BudgetVertAxisId, AxisQualificationV2>> = {
    ...(v2.axes ?? {}),
  };
  const axisCols: [BudgetVertAxisId, string | null][] = [
    ["climat_attenuation", o.ecoClimatAttenuation],
    ["climat_adaptation", o.ecoClimatAdaptation],
    ["eau", o.ecoEau],
    ["economie_circulaire", o.ecoEconomieCirculaire],
    ["pollutions", o.ecoPollutions],
    ["biodiversite_sols", o.ecoBiodiversiteSols],
  ];
  for (const [axisId, st] of axisCols) {
    if (st) axes[axisId] = { state: st as BudgetVertState };
  }
  if (Object.keys(axes).length > 0) v2.axes = axes;

  const phys: Partial<PhysicalEcologyV2> = { ...(v2.physical ?? {}) };
  if (toNum(o.co2TonnesPerYear) !== undefined) {
    phys.co2TonnesPerYear = toNum(o.co2TonnesPerYear);
  }
  if (toNum(o.solsHa) !== undefined) phys.solsHectares = toNum(o.solsHa);
  if (toNum(o.eauMm3PerYear) !== undefined) {
    phys.eauMillionM3PerYear = toNum(o.eauMm3PerYear);
  }
  if (Object.keys(phys).length > 0) v2.physical = phys;
  if (o.note) v2.rationale = o.note;

  return {
    ...legacy,
    ...(Object.keys(v2).length > 0 ? { v2 } : {}),
  };
}
