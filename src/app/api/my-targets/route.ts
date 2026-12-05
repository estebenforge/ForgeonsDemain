import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { currentUserId, canEdit } from "@/lib/auth/guards";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

export async function GET() {
  const uid = await currentUserId();
  if (!uid) return NextResponse.json([], { headers: PRIVATE_HEADERS });

  const store = getStore();
  const programs = await store.listPrograms();
  const targets = [];

  for (const p of programs) {
    const role = await store.getRole(p.id, uid);
    if (!canEdit(role)) continue;

    targets.push({
      programId: p.id,
      title: p.title,
      blocs: p.blocs.map((b) => ({
        id: b.id,
        title: b.title,
        chapters: b.chapters.map((c) => ({
          id: c.id,
          title: c.title,
          intentions: c.intentions.map((it) => ({ id: it.id, title: it.title })),
        })),
      })),
    });
  }

  return NextResponse.json(targets, { headers: PRIVATE_HEADERS });
}
