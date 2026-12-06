"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import { requireAuth } from "@/lib/auth/guards";

export async function acceptInvitationAction(formData: FormData) {
  const code = String(formData.get("code") ?? "").trim();
  const userId = await requireAuth();
  const res = await getStore().redeemInvitationLink(code, userId);
  if (!res.ok) {
    redirect(`/rejoindre/${encodeURIComponent(code)}?error=${encodeURIComponent(res.error)}`);
  }
  revalidatePath(`/editeur/${res.programId}/communaute`);
  revalidatePath(`/programme/${res.programSlug}`);
  redirect(`/programme/${res.programSlug}`);
}
