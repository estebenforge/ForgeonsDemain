import { z } from "zod";
import {
  apiJson,
  getApiProgramReadAccess,
  parseJsonBody,
  requireApiProgramEditor,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { nextVersion } from "@/lib/diff";

export const dynamic = "force-dynamic";

const createVersionSchema = z.object({
  increment: z.number().finite().positive().max(100).default(0.1),
  message: z.string().trim().max(1000).optional(),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in access) return access.response;

  const url = new URL(request.url);
  const includeSnapshots = url.searchParams.get("includeSnapshots") === "1";
  const versions = includeSnapshots
    ? await getStore().listVersions(access.program.id)
    : await getStore().listVersionSummaries(access.program.id);
  return apiJson({ versions });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await requireApiProgramEditor(id, authRes.user);
  if ("response" in access) return access.response;

  const parsed = await parseJsonBody(request, createVersionSchema);
  if (!parsed.ok) return parsed.response;

  const store = getStore();
  const program = access.program;
  const label = nextVersion(program.version, parsed.data.increment);
  const version = {
    id: `ver-${crypto.randomUUID().slice(0, 8)}`,
    programId: program.id,
    version: label,
    blocs: program.blocs,
    avantPropos: program.avantPropos,
    macroBudget: program.macroBudget,
    message: parsed.data.message,
    createdBy: authRes.user.id,
    createdAt: new Date().toISOString(),
  };

  await store.commitVersion(version);
  return apiJson({ version }, 201);
}
