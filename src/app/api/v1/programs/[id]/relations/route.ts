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
import { measureRelationCreateSchema } from "@/lib/chiffrage/v2/types";
import { flattenMeasures } from "@/lib/derived";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in access) return access.response;

  const relations = flattenMeasures(access.program).flatMap(
    (mc) => mc.measure.relations ?? [],
  );
  return apiJson({ relations });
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

  const parsed = await parseJsonBody(request, measureRelationCreateSchema);
  if (!parsed.ok) return parsed.response;

  const allIds = new Set(flattenMeasures(access.program).map((m) => m.measure.id));
  if (!allIds.has(parsed.data.sourceMeasureId) || !allIds.has(parsed.data.targetMeasureId)) {
    return apiError("Mesure source ou cible introuvable dans ce programme.", 404);
  }

  const relation = await getStore().addMeasureRelation({
    programId: access.program.id,
    ...parsed.data,
  });
  return apiJson({ relation }, 201);
}

const deleteRelationSchema = z.object({
  relationId: z.string().trim().min(1).max(128),
});

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await requireApiProgramEditor(id, authRes.user);
  if ("response" in access) return access.response;

  const parsed = await parseJsonBody(request, deleteRelationSchema);
  if (!parsed.ok) return parsed.response;

  await getStore().removeMeasureRelation(access.program.id, parsed.data.relationId);
  return apiJson({ ok: true, deletedRelationId: parsed.data.relationId });
}
