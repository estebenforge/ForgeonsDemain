"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import { requireAuth } from "@/lib/auth/guards";
import { newProgram } from "@/lib/factories";
import { ANTI_SPAM_QUOTAS, checkRateLimit } from "@/lib/rate-limit";
import { organizationCreateSchema } from "@/lib/validation";

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function createOrganizationAction(formData: FormData) {
  const userId = await requireAuth();
  const rl = checkRateLimit(
    `org-create:${userId}`,
    ANTI_SPAM_QUOTAS.organizationCreate.max,
    ANTI_SPAM_QUOTAS.organizationCreate.windowMs,
  );
  if (!rl.allowed) {
    throw new Error(
      `Limite atteinte (${ANTI_SPAM_QUOTAS.organizationCreate.max} organisations/heure). Réessayez dans ${Math.ceil(rl.retryAfterSeconds / 60)} min.`,
    );
  }
  const rawWebsite = String(formData.get("websiteUrl") ?? "").trim();
  const parsed = organizationCreateSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    description: String(formData.get("description") ?? "").trim() || undefined,
    websiteUrl: rawWebsite || undefined,
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Données invalides.");
  }

  const baseSlug = slugify(parsed.data.name) || `org-${randomUUID().slice(0, 6)}`;
  const store = getStore();
  const existing = await store.getOrganizationBySlug(baseSlug);
  const slug = existing ? `${baseSlug}-${randomUUID().slice(0, 4)}` : baseSlug;

  const org = await store.createOrganization({
    name: parsed.data.name,
    slug,
    description: parsed.data.description,
    websiteUrl: parsed.data.websiteUrl,
    adminUserId: userId,
  });
  revalidatePath("/organisations");
  redirect(`/organisations/${org.slug}`);
}

export async function createOrgProgramAction(formData: FormData) {
  const userId = await requireAuth();
  const rl = checkRateLimit(
    `prog-create:${userId}`,
    ANTI_SPAM_QUOTAS.programCreate.max,
    ANTI_SPAM_QUOTAS.programCreate.windowMs,
  );
  if (!rl.allowed) {
    throw new Error(
      `Limite atteinte (${ANTI_SPAM_QUOTAS.programCreate.max} créations de programme/heure). Réessayez dans ${Math.ceil(rl.retryAfterSeconds / 60)} min.`,
    );
  }
  const organizationId = String(formData.get("organizationId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const store = getStore();

  const orgRole = await store.getOrganizationRole(organizationId, userId);
  if (!orgRole) {
    throw new Error("Vous devez être membre de l'organisation pour créer un programme.");
  }

  const prog = newProgram();
  if (title) prog.title = title.slice(0, 200);
  prog.organizationId = organizationId;

  await store.createProgram(prog, userId);
  revalidatePath("/organisations");
  revalidatePath("/decouvrir");
  redirect(`/editeur/${prog.id}`);
}
