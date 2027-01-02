"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import {
  canModerateThreads,
  canReadProgram,
  requireAuth,
  roleFor,
} from "@/lib/auth/guards";
import { commentCreateSchema, threadCreateSchema } from "@/lib/validation";
import { ANTI_SPAM_QUOTAS, checkRateLimit } from "@/lib/rate-limit";
import type { ThreadStatus } from "@/types";

export async function createThreadAction(formData: FormData) {
  const userId = await requireAuth();
  const rawTargetType = String(formData.get("targetType") ?? "").trim() || null;
  const rawTargetId = String(formData.get("targetId") ?? "").trim() || null;

  const parsed = threadCreateSchema.safeParse({
    programId: String(formData.get("programId") ?? ""),
    title: String(formData.get("title") ?? ""),
    body: String(formData.get("body") ?? ""),
    scope: String(formData.get("scope") ?? "public") === "interne" ? "interne" : "public",
    targetType: rawTargetType,
    targetId: rawTargetId,
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Données de débat invalides.");
  }

  const store = getStore();
  const program = await store.getProgramById(parsed.data.programId);
  if (!program) throw new Error("Programme introuvable.");

  const access = await canReadProgram(program);
  if (!access.allowed) throw new Error("Accès refusé sur ce programme.");

  // Les débats internes sont réservés aux membres ; un programme privé force scope = interne.
  const isMember = access.role !== null;
  if (parsed.data.scope === "interne" && !isMember) {
    throw new Error("Seuls les membres peuvent ouvrir un débat interne.");
  }
  const effectiveScope =
    program.visibility === "prive" ? "interne" : parsed.data.scope;

  const tQuota = isMember ? ANTI_SPAM_QUOTAS.threadMember : ANTI_SPAM_QUOTAS.threadPublic;
  const tRl = checkRateLimit(`thread:${program.id}:${userId}`, tQuota.max, tQuota.windowMs);
  if (!tRl.allowed) {
    throw new Error(
      `Limite anti-spam atteinte (${tQuota.max} débats/heure). Réessayez dans ${Math.ceil(tRl.retryAfterSeconds / 60)} min.`,
    );
  }

  const thread = await store.createThread({
    programId: program.id,
    authorId: userId,
    title: parsed.data.title,
    body: parsed.data.body,
    scope: effectiveScope,
    targetType: parsed.data.targetType ?? null,
    targetId: parsed.data.targetId ?? null,
  });

  revalidatePath(`/programme/${program.slug}/debats`);
  revalidatePath(`/programme/${program.slug}`);
  redirect(`/programme/${program.slug}/debats/${thread.id}`);
}

export async function createCommentAction(formData: FormData) {
  const userId = await requireAuth();
  const parsed = commentCreateSchema.safeParse({
    threadId: String(formData.get("threadId") ?? ""),
    parentId: String(formData.get("parentId") ?? "").trim() || null,
    body: String(formData.get("body") ?? ""),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Commentaire invalide.");
  }

  const store = getStore();
  const thread = await store.getThread(parsed.data.threadId);
  if (!thread) throw new Error("Débat introuvable.");
  if (thread.status === "verrouille") {
    throw new Error("Ce débat est verrouillé.");
  }

  const program = await store.getProgramById(thread.programId);
  if (!program) throw new Error("Programme introuvable.");
  const access = await canReadProgram(program);
  if (!access.allowed) throw new Error("Accès refusé.");
  if (thread.scope === "interne" && !access.role) {
    throw new Error("Débat interne réservé aux membres.");
  }

  const cQuota = access.role
    ? ANTI_SPAM_QUOTAS.commentMember
    : ANTI_SPAM_QUOTAS.commentPublic;
  const cRl = checkRateLimit(`comment:${program.id}:${userId}`, cQuota.max, cQuota.windowMs);
  if (!cRl.allowed) {
    throw new Error(
      `Limite anti-spam atteinte (${cQuota.max} commentaires/heure). Réessayez dans ${Math.ceil(cRl.retryAfterSeconds / 60)} min.`,
    );
  }

  if (parsed.data.parentId) {
    const threadComments = await store.listComments(thread.id);
    if (!threadComments.some((c) => c.id === parsed.data.parentId)) {
      throw new Error("Commentaire parent introuvable dans ce débat.");
    }
  }

  await store.createComment({
    threadId: thread.id,
    authorId: userId,
    parentId: parsed.data.parentId ?? null,
    body: parsed.data.body,
  });

  if (thread.authorId !== userId) {
    await store.createNotification({
      userId: thread.authorId,
      actorId: userId,
      programId: program.id,
      type: "thread_reponse",
      title: `Nouvelle réponse sur « ${thread.title} »`,
      linkUrl: `/programme/${program.slug}/debats/${thread.id}`,
    });
  }

  revalidatePath(`/programme/${program.slug}/debats/${thread.id}`);
  revalidatePath(`/programme/${program.slug}/debats`);
}

export async function updateThreadStatusAction(formData: FormData) {
  const userId = await requireAuth();
  const threadId = String(formData.get("threadId") ?? "");
  const nextStatus = String(formData.get("status") ?? "") as ThreadStatus;
  if (!["ouvert", "resolu", "verrouille"].includes(nextStatus)) {
    throw new Error("Statut invalide.");
  }

  const store = getStore();
  const thread = await store.getThread(threadId);
  if (!thread) return;
  const program = await store.getProgramById(thread.programId);
  if (!program) return;

  const role = await roleFor(program.id);
  const isAuthorResolving = thread.authorId === userId && nextStatus !== "verrouille";
  if (!canModerateThreads(role) && !isAuthorResolving) {
    throw new Error("Droits de modération requis.");
  }

  await store.updateThread(thread.id, {
    status: nextStatus,
    resolvedById: nextStatus === "resolu" ? userId : null,
  });

  revalidatePath(`/programme/${program.slug}/debats/${thread.id}`);
  revalidatePath(`/programme/${program.slug}/debats`);
}

export async function togglePinThreadAction(formData: FormData) {
  const threadId = String(formData.get("threadId") ?? "");
  const pinned = String(formData.get("pinned") ?? "") === "true";

  const store = getStore();
  const thread = await store.getThread(threadId);
  if (!thread) return;
  const program = await store.getProgramById(thread.programId);
  if (!program) return;

  const role = await roleFor(program.id);
  if (!canModerateThreads(role)) throw new Error("Droits de modération requis.");

  await store.updateThread(thread.id, { pinned });
  revalidatePath(`/programme/${program.slug}/debats/${thread.id}`);
  revalidatePath(`/programme/${program.slug}/debats`);
}

export async function moderateCommentAction(formData: FormData) {
  const commentId = String(formData.get("commentId") ?? "");
  const threadId = String(formData.get("threadId") ?? "");
  const isModerated = String(formData.get("isModerated") ?? "") === "true";

  const store = getStore();
  const thread = await store.getThread(threadId);
  if (!thread) return;
  const program = await store.getProgramById(thread.programId);
  if (!program) return;

  const role = await roleFor(program.id);
  if (!canModerateThreads(role)) throw new Error("Droits de modération requis.");

  await store.moderateComment(thread.id, commentId, isModerated);
  revalidatePath(`/programme/${program.slug}/debats/${thread.id}`);
}
