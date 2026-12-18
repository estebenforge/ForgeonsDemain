"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStore } from "@/lib/db";
import { canReadProgram, currentUserId } from "@/lib/auth/guards";
import { safeHttpUrl } from "@/lib/validation";
import { findNode } from "@/lib/db/tree-ops";
import type { AttestationRecord, Source } from "@/types";

const attestationInputSchema = z.object({
  programId: z.string().min(1).max(128),
  slug: z.string().min(1).max(200),
  targetType: z.enum(["program", "measure"]),
  targetId: z.string().min(1).max(128),
  aspect: z.enum(["budget", "ecologie"]),
  stance: z.enum(["atteste", "reserve", "conteste"]),
  rationale: z.string().trim().min(10, "Motif trop court (10 caractères min.).").max(2000),
  sourceLabel: z.string().trim().max(200).optional(),
  sourceUrl: z
    .string()
    .trim()
    .max(2048)
    .optional()
    .refine((u) => !u || safeHttpUrl(u) !== undefined, {
      message: "Seules les URL http:// ou https:// sont autorisées.",
    }),
});

export async function upsertAttestationAction(input: {
  programId: string;
  slug: string;
  targetType: "program" | "measure";
  targetId: string;
  aspect: "budget" | "ecologie";
  stance: "atteste" | "reserve" | "conteste";
  rationale: string;
  sourceLabel?: string;
  sourceUrl?: string;
}): Promise<{ ok: true; attestation: AttestationRecord } | { ok: false; error: string }> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "Connexion requise pour publier une attestation." };

  const parsed = attestationInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };
  }

  const store = getStore();
  const [program, user] = await Promise.all([
    store.getProgramById(parsed.data.programId),
    store.getUser(uid),
  ]);
  if (!program || !user) return { ok: false, error: "Programme ou utilisateur introuvable." };

  const access = await canReadProgram(program);
  if (!access.allowed) return { ok: false, error: "Accès refusé." };

  // Qui peut attester ? Rôle `auditeur` sur le programme, OU compte certifié expert/association, OU propriétaire/collaborateur
  const canAudit =
    access.role === "auditeur" ||
    access.role === "proprietaire" ||
    access.role === "collaborateur" ||
    (user.verified && (user.badge === "expert" || user.badge === "association"));

  if (!canAudit) {
    return {
      ok: false,
      error:
        "Seuls les auditeurs du programme ou les comptes certifiés (expert / association) peuvent publier une attestation.",
    };
  }

  if (parsed.data.targetType === "program" && parsed.data.targetId !== program.id) {
    return { ok: false, error: "Cible programme invalide." };
  }
  if (parsed.data.targetType === "measure") {
    const found = findNode(program.blocs, parsed.data.targetId);
    if (!found || found.kind !== "measure") {
      return { ok: false, error: "Mesure introuvable sur ce programme." };
    }
  }

  const sources: Source[] = [];
  if (parsed.data.sourceUrl) {
    const validUrl = safeHttpUrl(parsed.data.sourceUrl);
    if (validUrl) {
      sources.push({
        label: parsed.data.sourceLabel || validUrl,
        url: validUrl,
      });
    }
  }

  const attestation = await store.upsertAttestation({
    programId: program.id,
    auditorId: uid,
    targetType: parsed.data.targetType,
    targetId: parsed.data.targetId,
    aspect: parsed.data.aspect,
    stance: parsed.data.stance,
    rationale: parsed.data.rationale,
    sources,
  });

  if (program.ownerId !== uid) {
    await store.createNotification({
      userId: program.ownerId,
      actorId: uid,
      programId: program.id,
      type: "attestation_ajoutee",
      title: `Nouvelle attestation (${parsed.data.aspect} · ${parsed.data.stance})`,
      body: parsed.data.rationale.slice(0, 180),
      linkUrl: `/programme/${program.slug}/attestations`,
    });
  }

  revalidatePath(`/programme/${program.slug}`);
  revalidatePath(`/programme/${program.slug}/attestations`);
  if (parsed.data.targetType === "measure") {
    revalidatePath(`/programme/${program.slug}/mesure/${parsed.data.targetId}`);
  }
  return { ok: true, attestation };
}

export async function deleteAttestationAction(input: {
  programId: string;
  slug: string;
  attestationId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "Connexion requise." };

  const store = getStore();
  await store.deleteAttestation(input.programId, input.attestationId, uid);
  revalidatePath(`/programme/${input.slug}`);
  revalidatePath(`/programme/${input.slug}/attestations`);
  return { ok: true };
}
