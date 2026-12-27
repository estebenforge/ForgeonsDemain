import { z } from "zod";
import {
  apiJson,
  parseJsonBody,
  requireApiProgramEditor,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { newBloc } from "@/lib/factories";
import { sourceSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const createBlocSchema = z.object({
  title: z.string().trim().min(1).max(200),
  intro: z.string().trim().max(8000).optional(),
  sources: z.array(sourceSchema).max(30).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await requireApiProgramEditor(id, authRes.user);
  if ("response" in access) return access.response;

  const parsed = await parseJsonBody(request, createBlocSchema);
  if (!parsed.ok) return parsed.response;

  const bloc = newBloc();
  bloc.title = parsed.data.title;
  if (parsed.data.intro !== undefined) bloc.intro = parsed.data.intro;
  if (parsed.data.sources !== undefined) bloc.sources = parsed.data.sources;

  await getStore().addBloc(access.program.id, bloc);

  return apiJson({ bloc }, 201);
}
