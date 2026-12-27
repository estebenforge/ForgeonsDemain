import { z } from "zod";
import {
  apiError,
  apiJson,
  parseJsonBody,
  requireApiBlocEditor,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { newChapter } from "@/lib/factories";
import { sourceSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const createChapterSchema = z.object({
  title: z.string().trim().min(1).max(200),
  intro: z.string().trim().max(8000).optional(),
  sources: z.array(sourceSchema).max(30).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; blocId: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id, blocId } = await params;
  const access = await requireApiBlocEditor(id, authRes.user, blocId);
  if ("response" in access) return access.response;

  if (!access.program.blocs.some((b) => b.id === blocId)) {
    return apiError("Bloc introuvable dans ce programme.", 404);
  }

  const parsed = await parseJsonBody(request, createChapterSchema);
  if (!parsed.ok) return parsed.response;

  const chapter = newChapter();
  chapter.title = parsed.data.title;
  if (parsed.data.intro !== undefined) chapter.intro = parsed.data.intro;
  if (parsed.data.sources !== undefined) chapter.sources = parsed.data.sources;

  await getStore().addChapter(access.program.id, blocId, chapter);
  return apiJson({ chapter }, 201);
}
