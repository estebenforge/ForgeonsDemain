import { z } from "zod";
import {
  apiError,
  apiJson,
  findBlocIdForChapter,
  getApiProgramReadAccess,
  parseJsonBody,
  requireApiBlocEditor,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { newIntention } from "@/lib/factories";
import { sourceSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const createIntentionSchema = z.object({
  title: z.string().trim().min(1).max(200),
  sens: z.string().trim().max(8000).default(""),
  sources: z.array(sourceSchema).max(30).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; chapterId: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id, chapterId } = await params;
  const readAccess = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in readAccess) return readAccess.response;

  const blocId = findBlocIdForChapter(readAccess.program, chapterId);
  if (!blocId) return apiError("Chapitre introuvable dans ce programme.", 404);

  const editAccess = await requireApiBlocEditor(id, authRes.user, blocId);
  if ("response" in editAccess) return editAccess.response;

  const parsed = await parseJsonBody(request, createIntentionSchema);
  if (!parsed.ok) return parsed.response;

  const intention = newIntention();
  intention.title = parsed.data.title;
  intention.sens = parsed.data.sens;
  if (parsed.data.sources !== undefined) intention.sources = parsed.data.sources;

  await getStore().addIntention(editAccess.program.id, chapterId, intention);
  return apiJson({ intention }, 201);
}
