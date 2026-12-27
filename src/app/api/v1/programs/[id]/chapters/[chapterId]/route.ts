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
import { sourceSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const patchChapterSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  intro: z.string().trim().max(8000).optional(),
  sources: z.array(sourceSchema).max(30).optional(),
});

export async function PATCH(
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

  const parsed = await parseJsonBody(request, patchChapterSchema);
  if (!parsed.ok) return parsed.response;

  await getStore().updateChapter(editAccess.program.id, chapterId, parsed.data);
  return apiJson({ ok: true, chapterId, updated: parsed.data });
}

export async function DELETE(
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

  const nextBlocs = editAccess.program.blocs.map((b) =>
    b.id === blocId
      ? { ...b, chapters: b.chapters.filter((c) => c.id !== chapterId) }
      : b,
  );
  await getStore().replaceBlocs(editAccess.program.id, nextBlocs);
  return apiJson({ ok: true, deletedChapterId: chapterId });
}
