import { z } from "zod";
import {
  apiError,
  apiJson,
  getApiProgramReadAccess,
  parseJsonBody,
  requireApiProgramEditor,
  requireApiUser,
} from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { canEditBudget } from "@/lib/permissions";
import { resolvePublishedProgram } from "@/lib/published";
import {
  computeBudgetV2,
  computeEmpreinteV2,
  macroLegacyToV2,
  programToCostingInputsV2,
} from "@/lib/chiffrage/v2";

export const dynamic = "force-dynamic";

const patchProgramSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  resume: z.string().trim().max(4000).optional(),
  avantPropos: z.string().trim().max(20000).optional(),
  organizationId: z.string().trim().min(1).max(128).nullable().optional(),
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

  const { program: rawProgram, role } = access;
  const canSeeDraft =
    role === "proprietaire" ||
    role === "collaborateur" ||
    role === "referent" ||
    canEditBudget(role) ||
    rawProgram.ownerId === authRes.user.id;
  const program = await resolvePublishedProgram(rawProgram, {
    allowDraft: canSeeDraft,
  });
  const inputs = programToCostingInputsV2(program);
  const budgetV2 = computeBudgetV2(inputs, macroLegacyToV2(program.macroBudget));
  const empreinteV2 = computeEmpreinteV2(inputs);

  return apiJson({
    program,
    myRole: role,
    chiffrageV2: {
      budget: budgetV2,
      empreinte: empreinteV2,
    },
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await requireApiProgramEditor(id, authRes.user);
  if ("response" in access) return access.response;

  const parsed = await parseJsonBody(request, patchProgramSchema);
  if (!parsed.ok) return parsed.response;

  const store = getStore();
  if (parsed.data.organizationId) {
    const orgRole = await store.getOrganizationRole(
      parsed.data.organizationId,
      authRes.user.id,
    );
    if (!orgRole) {
      return apiError("Vous n'êtes pas membre de cette organisation.", 403);
    }
  }

  const { title, resume, avantPropos, organizationId } = parsed.data;
  if (title !== undefined || resume !== undefined || organizationId !== undefined) {
    await store.updateProgram(access.program.id, {
      ...(title !== undefined ? { title } : {}),
      ...(resume !== undefined ? { resume } : {}),
      ...(organizationId !== undefined ? { organizationId } : {}),
    });
  }
  if (avantPropos !== undefined) {
    await store.updateAvantPropos(access.program.id, avantPropos);
  }

  const updated = await store.getProgramById(access.program.id);
  return apiJson({ program: updated });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;

  const { id } = await params;
  const access = await getApiProgramReadAccess(id, authRes.user);
  if ("response" in access) return access.response;

  const isOwner =
    access.role === "proprietaire" ||
    access.program.ownerId === authRes.user.id;
  if (!isOwner) {
    return apiError(
      "Accès refusé : seul le propriétaire peut supprimer ce programme.",
      403,
    );
  }

  await getStore().deleteProgram(access.program.id);
  return apiJson({ ok: true, deletedProgramId: access.program.id });
}
