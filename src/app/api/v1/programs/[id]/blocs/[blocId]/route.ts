import { z } from "zod";
import {
  apiError,
  apiJson,
  parseJsonBody,
  requireApiBlocEditor,
  requireApiProgramEditor,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { sourceSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const patchBlocSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  intro: z.string().trim().max(8000).optional(),
  sources: z.array(sourceSchema).max(30).optional(),
});

export async function PATCH(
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

  const parsed = await parseJsonBody(request, patchBlocSchema);
  if (!parsed.ok) return parsed.response;

  await getStore().updateBloc(access.program.id, blocId, parsed.data);
  return apiJson({ ok: true, blocId, updated: parsed.data });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; blocId: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id, blocId } = await params;
  const access = await requireApiProgramEditor(id, authRes.user);
  if ("response" in access) return access.response;

  if (!access.program.blocs.some((b) => b.id === blocId)) {
    return apiError("Bloc introuvable dans ce programme.", 404);
  }

  const nextBlocs = access.program.blocs.filter((b) => b.id !== blocId);
  await getStore().replaceBlocs(access.program.id, nextBlocs);
  return apiJson({ ok: true, deletedBlocId: blocId });
}
