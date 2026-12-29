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
import { newMeasure } from "@/lib/factories";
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

const createMeasureSchema = z.object({
  title: z.string().trim().min(1).max(240),
  body: z.string().trim().max(20000).default(""),
  status: measureStatusSchema.default("redaction"),
  sources: z.array(sourceSchema).max(30).optional(),
  smart: smartSchema.optional(),
  budgetV2: measureBudgetV2Schema.optional(),
  ecologieV2: measureEcologyV2Schema.optional(),
});

export async function POST(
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

  const parsed = await parseJsonBody(request, createMeasureSchema);
  if (!parsed.ok) return parsed.response;

  const measure = newMeasure();
  measure.title = parsed.data.title;
  measure.body = parsed.data.body;
  measure.status = parsed.data.status;
  if (parsed.data.sources !== undefined) measure.sources = parsed.data.sources;
  if (parsed.data.smart !== undefined) measure.smart = parsed.data.smart;
  if (parsed.data.budgetV2 !== undefined) measure.budgetV2 = parsed.data.budgetV2;
  if (parsed.data.ecologieV2 !== undefined) measure.ecologieV2 = parsed.data.ecologieV2;

  await getStore().addMeasure(editAccess.program.id, intentionId, measure);
  return apiJson({ measure }, 201);
}
