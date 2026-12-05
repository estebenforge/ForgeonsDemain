import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { currentUserId, canEdit } from "@/lib/auth/guards";

// Cibles de fork : les programmes que l'utilisateur connecté peut éditer
// (propriétaire ou collaborateur), avec leur arborescence (blocs → chapitres →
// intentions). Le client choisit le parent d'accueil au niveau qui convient
// selon ce qu'on forke (une mesure va dans une intention, une intention dans un
// chapitre, un chapitre dans un bloc, un bloc à la racine du programme).
// Non connecté → liste vide (le bouton propose alors de se connecter).
export async function GET() {
  const uid = await currentUserId();
  if (!uid) return NextResponse.json([]);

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

  return NextResponse.json(targets);
}
