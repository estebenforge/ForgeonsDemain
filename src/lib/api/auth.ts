import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { getStore } from "@/lib/db";
import { canEditBloc, canEditBudget } from "@/lib/permissions";
import type { Program, Role, User } from "@/types";

function canEditRole(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur";
}

export const API_TOKEN_PREFIX = "fd_live_";

export function hashApiToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateApiToken(): {
  rawToken: string;
  prefix: string;
  tokenHash: string;
} {
  const secret = crypto.randomBytes(32).toString("base64url");
  const rawToken = `${API_TOKEN_PREFIX}${secret}`;
  const prefix = rawToken.slice(0, 14);
  const tokenHash = hashApiToken(rawToken);
  return { rawToken, prefix, tokenHash };
}

export function apiJson(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function apiError(
  message: string,
  status = 400,
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    { error: message, ...(details !== undefined ? { details } : {}) },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function authenticateApiRequest(
  request: Request,
): Promise<User | null> {
  const authHeader = request.headers.get("authorization") ?? "";
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const xApiKey = request.headers.get("x-api-key")?.trim() ?? "";
  const rawToken = bearerMatch ? bearerMatch[1].trim() : xApiKey;
  if (!rawToken || !rawToken.startsWith(API_TOKEN_PREFIX) || rawToken.length < 24) {
    return null;
  }
  const tokenHash = hashApiToken(rawToken);
  return getStore().resolveApiTokenUser(tokenHash);
}

export async function requireApiUser(
  request: Request,
): Promise<{ user: User } | { response: NextResponse }> {
  const user = await authenticateApiRequest(request);
  if (!user) {
    return {
      response: apiError(
        "Authentification requise. Fournissez un en-tête Authorization: Bearer fd_live_... ou X-API-Key: fd_live_...",
        401,
      ),
    };
  }
  return { user };
}

export async function parseJsonBody<T extends z.ZodTypeAny>(
  request: Request,
  schema: T,
): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { ok: false, response: apiError("Corps JSON invalide.", 400) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: apiError("Données invalides.", 400, parsed.error.flatten()),
    };
  }
  return { ok: true, data: parsed.data };
}

/** Résout un programme par son id OU son slug. */
export async function findProgramByIdOrSlug(idOrSlug: string): Promise<Program | null> {
  const store = getStore();
  const byId = await store.getProgramById(idOrSlug);
  if (byId) return byId;
  return store.getProgramBySlug(idOrSlug);
}

export async function getApiProgramReadAccess(
  idOrSlug: string,
  user: User,
): Promise<{ program: Program; role: Role | null } | { response: NextResponse }> {
  const program = await findProgramByIdOrSlug(idOrSlug);
  if (!program) {
    return { response: apiError("Programme introuvable.", 404) };
  }
  const role = await getStore().getRole(program.id, user.id);
  const isMember = role !== null || program.ownerId === user.id;
  if (program.visibility !== "public" && !isMember) {
    // Ne jamais révéler l'existence d'un programme privé
    return { response: apiError("Programme introuvable.", 404) };
  }
  return { program, role };
}

export async function requireApiProgramEditor(
  idOrSlug: string,
  user: User,
): Promise<{ program: Program; role: Role } | { response: NextResponse }> {
  const access = await getApiProgramReadAccess(idOrSlug, user);
  if ("response" in access) return access;
  if (!canEditRole(access.role)) {
    return {
      response: apiError(
        "Accès refusé : rôle propriétaire ou collaborateur requis.",
        403,
      ),
    };
  }
  return { program: access.program, role: access.role! };
}

export async function requireApiBudgetEditor(
  idOrSlug: string,
  user: User,
): Promise<{ program: Program; role: Role } | { response: NextResponse }> {
  const access = await getApiProgramReadAccess(idOrSlug, user);
  if ("response" in access) return access;
  if (!canEditBudget(access.role)) {
    return {
      response: apiError(
        "Accès refusé : rôle propriétaire, collaborateur ou gestionnaire budget requis.",
        403,
      ),
    };
  }
  return { program: access.program, role: access.role! };
}

export function findBlocIdForChapter(program: Program, chapterId: string): string | null {
  for (const b of program.blocs) {
    if (b.chapters.some((c) => c.id === chapterId)) return b.id;
  }
  return null;
}

export function findBlocIdForIntention(program: Program, intentionId: string): string | null {
  for (const b of program.blocs) {
    for (const c of b.chapters) {
      if (c.intentions.some((i) => i.id === intentionId)) return b.id;
    }
  }
  return null;
}

export function findBlocIdForMeasure(program: Program, measureId: string): string | null {
  for (const b of program.blocs) {
    for (const c of b.chapters) {
      for (const i of c.intentions) {
        if (i.measures.some((m) => m.id === measureId)) return b.id;
      }
    }
  }
  return null;
}

export async function requireApiBlocEditor(
  idOrSlug: string,
  user: User,
  blocId: string,
): Promise<{ program: Program; role: Role } | { response: NextResponse }> {
  const access = await getApiProgramReadAccess(idOrSlug, user);
  if ("response" in access) return access;
  const { program, role } = access;
  if (canEditRole(role)) return { program, role: role! };
  if (role === "referent") {
    const scoped = await getStore().getUserScopedBlocIds(program.id, user.id);
    if (canEditBloc(role, scoped, blocId)) {
      return { program, role };
    }
  }
  return {
    response: apiError(
      "Accès refusé : vous n'avez pas les droits d'édition sur ce bloc.",
      403,
    ),
  };
}
