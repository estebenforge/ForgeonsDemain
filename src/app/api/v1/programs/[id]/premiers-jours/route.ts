import { z } from "zod";
import {
  apiError,
  apiJson,
  getApiProgramReadAccess,
  parseJsonBody,
  requireApiProgramEditor,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { flattenMeasures } from "@/lib/derived";

export const dynamic = "force-dynamic";

const savePremiersJoursSchema = z.object({
  items: z
    .array(
      z.object({
        measureId: z.string().trim().min(1).max(128),
        phase: z.enum(["jour-1", "semaine-1", "cent-jours"]),
        vehicule: z.string().trim().min(1).max(160),
      }),
    )
    .max(60),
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

  return apiJson({ premiersJours: access.program.premiersJours ?? [] });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await requireApiProgramEditor(id, authRes.user);
  if ("response" in access) return access.response;

  const parsed = await parseJsonBody(request, savePremiersJoursSchema);
  if (!parsed.ok) return parsed.response;

  const validIds = new Set(flattenMeasures(access.program).map((m) => m.measure.id));
  const invalid = parsed.data.items.find((it) => !validIds.has(it.measureId));
  if (invalid) {
    return apiError(`Mesure introuvable dans ce programme : ${invalid.measureId}`, 404);
  }

  await getStore().savePremiersJours(access.program.id, parsed.data.items);
  return apiJson({ ok: true, count: parsed.data.items.length });
}
