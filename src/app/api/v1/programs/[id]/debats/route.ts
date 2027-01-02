import { z } from "zod";
import {
  apiError,
  apiJson,
  getApiProgramReadAccess,
  parseJsonBody,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { ANTI_SPAM_QUOTAS, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const createThreadSchema = z.object({
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(3).max(10000),
  scope: z.enum(["interne", "public"]).default("interne"),
  targetType: z
    .enum(["bloc", "chapter", "intention", "measure", "proposition"])
    .nullable()
    .optional(),
  targetId: z.string().trim().min(1).max(128).nullable().optional(),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in access) return access.response;

  const includeInternal =
    access.role !== null || access.program.ownerId === authRes.user.id;
  const threads = await getStore().listThreads(access.program.id, {
    includeInternal,
  });
  return apiJson({ threads });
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

  const parsed = await parseJsonBody(request, createThreadSchema);
  if (!parsed.ok) return parsed.response;

  const isMember =
    access.role !== null || access.program.ownerId === authRes.user.id;
  if (parsed.data.scope === "interne" && !isMember) {
    return apiError("Les débats internes sont réservés aux membres du programme.", 403);
  }

  const tQuota = isMember
    ? ANTI_SPAM_QUOTAS.threadMember
    : ANTI_SPAM_QUOTAS.threadPublic;
  const tRl = checkRateLimit(
    `thread:${access.program.id}:${authRes.user.id}`,
    tQuota.max,
    tQuota.windowMs,
  );
  if (!tRl.allowed) {
    return apiError(
      `Limite anti-spam atteinte (${tQuota.max} débats/heure). Réessayez dans ${Math.ceil(tRl.retryAfterSeconds / 60)} min.`,
      429,
    );
  }

  const thread = await getStore().createThread({
    programId: access.program.id,
    authorId: authRes.user.id,
    title: parsed.data.title,
    body: parsed.data.body,
    scope: parsed.data.scope,
    targetType: parsed.data.targetType ?? null,
    targetId: parsed.data.targetId ?? null,
  });

  return apiJson({ thread }, 201);
}
