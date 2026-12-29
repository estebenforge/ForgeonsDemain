import { z } from "zod";
import {
  apiError,
  apiJson,
  findBlocIdForIntention,
  getApiProgramReadAccess,
  parseJsonBody,
  requireApiBlocEditor,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { sourceSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const patchIntentionSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  sens: z.string().trim().max(8000).optional(),
  keyMeasureId: z.string().trim().min(1).max(128).nullable().optional(),
  sources: z.array(sourceSchema).max(30).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; intentionId: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id, intentionId } = await params;
  const readAccess = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in readAccess) return readAccess.response;

  const blocId = findBlocIdForIntention(readAccess.program, intentionId);
  if (!blocId) return apiError("Intention introuvable dans ce programme.", 404);

  const editAccess = await requireApiBlocEditor(id, authRes.user, blocId);
  if ("response" in editAccess) return editAccess.response;

  const parsed = await parseJsonBody(request, patchIntentionSchema);
  if (!parsed.ok) return parsed.response;

  await getStore().updateIntention(editAccess.program.id, intentionId, parsed.data);
  return apiJson({ ok: true, intentionId, updated: parsed.data });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; intentionId: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id, intentionId } = await params;
  const readAccess = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in readAccess) return readAccess.response;

  const blocId = findBlocIdForIntention(readAccess.program, intentionId);
  if (!blocId) return apiError("Intention introuvable dans ce programme.", 404);

  const editAccess = await requireApiBlocEditor(id, authRes.user, blocId);
  if ("response" in editAccess) return editAccess.response;

  const deleted = await getStore().deleteIntention(editAccess.program.id, intentionId);
  if (!deleted) return apiError("Intention introuvable dans ce programme.", 404);
  return apiJson({ ok: true, deletedIntentionId: intentionId });
}
