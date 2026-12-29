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

  const editAccess = await requireApiBlocEditor(id, authRes.user, blocId);
  if ("response" in editAccess) return editAccess.response;

  const parsed = await parseJsonBody(request, patchMeasureSchema);
  if (!parsed.ok) return parsed.response;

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

  const nextBlocs = editAccess.program.blocs.map((b) =>
    b.id === blocId
      ? {
          ...b,
          chapters: b.chapters.map((c) => ({
            ...c,
            intentions: c.intentions.map((i) => ({
              ...i,
              keyMeasureId: i.keyMeasureId === measureId ? null : i.keyMeasureId,
              measures: i.measures.filter((m) => m.id !== measureId),
            })),
          })),
        }
      : b,
  );
  await getStore().replaceBlocs(editAccess.program.id, nextBlocs);
  return apiJson({ ok: true, deletedMeasureId: measureId });
}
