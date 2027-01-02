import { z } from "zod";
import {
  apiError,
  apiJson,
  getApiProgramReadAccess,
  parseJsonBody,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { newIntention, newMeasure } from "@/lib/factories";
import { computePropositionDiff } from "@/lib/proposition-diff";
import { ANTI_SPAM_QUOTAS, checkRateLimit } from "@/lib/rate-limit";
import type { PropositionPayload } from "@/types";

export const dynamic = "force-dynamic";

const createPropositionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("nouvelle-mesure"),
    intentionId: z.string().trim().min(1).max(128),
    title: z.string().trim().min(2).max(240),
    body: z.string().trim().max(20000).default(""),
    suggestKey: z.boolean().default(false),
    impact: z.string().trim().max(1000).optional(),
  }),
  z.object({
    kind: z.literal("modifier-mesure"),
    measureId: z.string().trim().min(1).max(128),
    title: z.string().trim().min(2).max(240).optional(),
    body: z.string().trim().max(20000).optional(),
    impact: z.string().trim().max(1000).optional(),
  }),
  z.object({
    kind: z.literal("nouvelle-intention"),
    chapterId: z.string().trim().min(1).max(128),
    title: z.string().trim().min(2).max(240),
    sens: z.string().trim().max(8000).default(""),
    impact: z.string().trim().max(1000).optional(),
  }),
  z.object({
    kind: z.literal("modifier-sens"),
    intentionId: z.string().trim().min(1).max(128),
    sens: z.string().trim().min(2).max(8000),
    impact: z.string().trim().max(1000).optional(),
  }),
]);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in access) return access.response;

  const propositions = await getStore().listPropositions(access.program.id);
  return apiJson({ propositions });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in access) return access.response;

  const { program, role } = access;
  const isMember = role !== null || program.ownerId === authRes.user.id;
  const policy = program.governance?.propositionsPolicy ?? "membres_uniquement";
  if (policy === "membres_uniquement" && !isMember) {
    return apiError(
      "Seuls les membres de ce programme peuvent soumettre une proposition.",
      403,
    );
  }

  const quota = isMember
    ? ANTI_SPAM_QUOTAS.propositionMember
    : ANTI_SPAM_QUOTAS.propositionPublic;
  const rl = checkRateLimit(
    `prop:${program.id}:${authRes.user.id}`,
    quota.max,
    quota.windowMs,
  );
  if (!rl.allowed) {
    return apiError(
      `Limite anti-spam atteinte (${quota.max} propositions/heure). Réessayez dans ${Math.ceil(rl.retryAfterSeconds / 60)} min.`,
      429,
    );
  }

  const parsed = await parseJsonBody(request, createPropositionSchema);
  if (!parsed.ok) return parsed.response;

  let payload: PropositionPayload;
  if (parsed.data.kind === "nouvelle-mesure") {
    const measure = newMeasure();
    measure.title = parsed.data.title;
    measure.body = parsed.data.body;
    payload = {
      kind: "nouvelle-mesure",
      intentionId: parsed.data.intentionId,
      measure,
      suggestKey: parsed.data.suggestKey,
    };
  } else if (parsed.data.kind === "modifier-mesure") {
    payload = {
      kind: "modifier-mesure",
      measureId: parsed.data.measureId,
      patch: {
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        ...(parsed.data.body !== undefined ? { body: parsed.data.body } : {}),
      },
    };
  } else if (parsed.data.kind === "nouvelle-intention") {
    const intention = newIntention();
    intention.title = parsed.data.title;
    intention.sens = parsed.data.sens;
    payload = {
      kind: "nouvelle-intention",
      chapterId: parsed.data.chapterId,
      intention,
    };
  } else {
    payload = {
      kind: "modifier-sens",
      intentionId: parsed.data.intentionId,
      sens: parsed.data.sens,
    };
  }

  let diff;
  try {
    diff = computePropositionDiff(program, payload);
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Cible de proposition invalide.",
      400,
    );
  }

  const created = await getStore().createProposition({
    id: `prop-${crypto.randomUUID().slice(0, 8)}`,
    programId: program.id,
    kind: payload.kind,
    targetLabel: diff.targetLabel,
    authorId: authRes.user.id,
    state: "proposee",
    createdLabel: "à l'instant",
    avant: diff.avant,
    apres: diff.apres,
    impact: parsed.data.impact,
    payload,
  });

  return apiJson({ proposition: created }, 201);
}
