import { z } from "zod";
import {
  apiJson,
  parseJsonBody,
  requireApiProgramEditor,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import {
  measureBudgetV2Schema,
  measureEcologyV2Schema,
} from "@/lib/chiffrage/v2/types";
import { measureStatusSchema, sourceSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const batchItemSchema = z.object({
  measureId: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(240).optional(),
  body: z.string().trim().max(20000).optional(),
  status: measureStatusSchema.optional(),
  sources: z.array(sourceSchema).max(30).optional(),
  budgetV2: measureBudgetV2Schema.optional(),
  ecologieV2: measureEcologyV2Schema.optional(),
});

const batchPatchSchema = z.object({
  updates: z.array(batchItemSchema).min(1).max(250),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await requireApiProgramEditor(id, authRes.user);
  if ("response" in access) return access.response;

  const parsed = await parseJsonBody(request, batchPatchSchema);
  if (!parsed.ok) return parsed.response;

  const formatted = parsed.data.updates.map(({ measureId, ...patch }) => ({
    measureId,
    patch,
  }));

  const updatedCount = await getStore().batchUpdateMeasures(
    access.program.id,
    formatted,
  );

  return apiJson({ ok: true, updatedCount });
}
