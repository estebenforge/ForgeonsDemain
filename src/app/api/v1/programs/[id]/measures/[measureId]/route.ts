import { z } from "zod";
import {
  apiError,
  apiJson,
  findBlocIdForMeasure,
  getApiProgramReadAccess,
  parseJsonBody,
  requireApiBlocEditor,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import {
  measureBudgetV2Schema,
  measureEcologyV2Schema,
} from "@/lib/chiffrage/v2/types";
import { measureStatusSchema, sourceSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const smartSchema = z.object({
  indicateur: z.string().trim().min(1).max(300),
  valeurCible: z.string().trim().min(1).max(300),
  echeance: z.string().trim().min(1).max(120),
  pointDepart: z.string().trim().max(300).optional(),
});

const patchMeasureSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  body: z.string().trim().max(20000).optional(),
  status: measureStatusSchema.optional(),
  sources: z.array(sourceSchema).max(30).optional(),
  smart: smartSchema.optional(),
  budgetV2: measureBudgetV2Schema.optional(),
  ecologieV2: measureEcologyV2Schema.optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; measureId: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id, measureId } = await params;
  const readAccess = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in readAccess) return readAccess.response;

  const blocId = findBlocIdForMeasure(readAccess.program, measureId);
  if (!blocId) return apiError("Mesure introuvable dans ce programme.", 404);

  const parsed = await parseJsonBody(request, patchMeasureSchema);
  if (!parsed.ok) return parsed.response;

  const isBudgetManager = readAccess.role === "gestionnaire_budget";
  if (isBudgetManager) {
    const hasEditorialField =
      parsed.data.title !== undefined ||
      parsed.data.body !== undefined ||
      parsed.data.status !== undefined ||
      parsed.data.smart !== undefined;
    if (hasEditorialField) {
      return apiError(
        "Accès refusé : le rôle gestionnaire budget ne peut modifier que le chiffrage budgétaire, l'écologie et les sources.",
        403,
      );
    }
    await getStore().updateMeasure(readAccess.program.id, measureId, parsed.data);
    return apiJson({ ok: true, measureId, updated: parsed.data });
  }

  const editAccess = await requireApiBlocEditor(id, authRes.user, blocId);
  if ("response" in editAccess) return editAccess.response;

  await getStore().updateMeasure(editAccess.program.id, measureId, parsed.data);
  return apiJson({ ok: true, measureId, updated: parsed.data });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; measureId: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id, measureId } = await params;
  const readAccess = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in readAccess) return readAccess.response;

  const blocId = findBlocIdForMeasure(readAccess.program, measureId);
  if (!blocId) return apiError("Mesure introuvable dans ce programme.", 404);

  const editAccess = await requireApiBlocEditor(id, authRes.user, blocId);
  if ("response" in editAccess) return editAccess.response;

  const deleted = await getStore().deleteMeasure(editAccess.program.id, measureId);
  if (!deleted) return apiError("Mesure introuvable dans ce programme.", 404);
  return apiJson({ ok: true, deletedMeasureId: measureId });
}
