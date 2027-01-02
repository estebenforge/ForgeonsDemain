import { z } from "zod";
import { apiError, apiJson, parseJsonBody, requireApiUser } from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { newProgram } from "@/lib/factories";
import { flattenMeasures } from "@/lib/derived";
import { ANTI_SPAM_QUOTAS, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const createProgramSchema = z.object({
  title: z.string().trim().min(2).max(200),
  resume: z.string().trim().max(4000).optional(),
  avantPropos: z.string().trim().max(20000).optional(),
  organizationId: z.string().trim().min(1).max(128).nullable().optional(),
});

export async function GET(request: Request) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;
  const { user } = authRes;

  const url = new URL(request.url);
  const mineOnly = url.searchParams.get("mine") === "1";

  const store = getStore();
  const userPrograms = await store.listUserPrograms(user.id);
  const roleByProgramId = new Map(userPrograms.map((x) => [x.program.id, x.role]));

  const visiblePrograms = mineOnly
    ? userPrograms.map((x) => x.program)
    : (() => {
        const byId = new Map(userPrograms.map((x) => [x.program.id, x.program]));
        return store.listPublicPrograms().then((pub) => {
          for (const p of pub) {
            if (!byId.has(p.id)) byId.set(p.id, p);
          }
          return [...byId.values()];
        });
      })();

  const resolvedPrograms = await visiblePrograms;

  const items = resolvedPrograms.map((p) => {
    const role = roleByProgramId.get(p.id) ?? null;
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      resume: p.resume,
      visibility: p.visibility,
      version: p.version,
      organizationId: p.organizationId ?? null,
      myRole: role,
      blocsCount: p.blocs.length,
      measuresCount: flattenMeasures(p).length,
      stars: p.stars,
      forks: p.forks,
    };
  });

  return apiJson({ programs: items });
}

export async function POST(request: Request) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;
  const { user } = authRes;

  const rl = checkRateLimit(
    `prog-create:${user.id}`,
    ANTI_SPAM_QUOTAS.programCreate.max,
    ANTI_SPAM_QUOTAS.programCreate.windowMs,
  );
  if (!rl.allowed) {
    return apiError(
      `Limite atteinte (${ANTI_SPAM_QUOTAS.programCreate.max} créations de programme/heure). Réessayez dans ${Math.ceil(rl.retryAfterSeconds / 60)} min.`,
      429,
    );
  }

  const parsed = await parseJsonBody(request, createProgramSchema);
  if (!parsed.ok) return parsed.response;

  const store = getStore();
  if (parsed.data.organizationId) {
    const orgRole = await store.getOrganizationRole(
      parsed.data.organizationId,
      user.id,
    );
    if (!orgRole) {
      return apiError("Vous n'êtes pas membre de cette organisation.", 403);
    }
  }

  const draft = newProgram();
  draft.ownerId = user.id;
  draft.title = parsed.data.title;
  if (parsed.data.resume !== undefined) draft.resume = parsed.data.resume;
  if (parsed.data.avantPropos !== undefined) {
    draft.avantPropos = parsed.data.avantPropos;
  }
  if (parsed.data.organizationId) {
    draft.organizationId = parsed.data.organizationId;
  }

  await store.createProgram(draft, user.id);

  return apiJson(
    {
      program: {
        id: draft.id,
        slug: draft.slug,
        title: draft.title,
        resume: draft.resume,
        avantPropos: draft.avantPropos,
        visibility: draft.visibility,
        version: draft.version,
        organizationId: draft.organizationId ?? null,
      },
    },
    201,
  );
}
