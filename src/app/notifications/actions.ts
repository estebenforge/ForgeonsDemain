"use server";

import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import { requireAuth } from "@/lib/auth/guards";

export async function markNotificationReadAction(formData: FormData) {
  const userId = await requireAuth();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await getStore().markNotificationRead(id, userId);
  revalidatePath("/notifications");
}

export async function markAllNotificationsReadAction() {
  const userId = await requireAuth();
  await getStore().markAllNotificationsRead(userId);
  revalidatePath("/notifications");
}
