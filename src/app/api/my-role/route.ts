import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { currentUserId } from "@/lib/auth/guards";

// Rôle de l'utilisateur connecté sur un programme donné (null si non connecté /
// non membre). Sert à la page publique statique pour décider, CÔTÉ CLIENT, quels
// boutons d'auteur afficher (éditer = propriétaire|collaborateur ; supprimer =
// propriétaire). Le contrôle d'accès réel reste côté serveur dans les actions.
export async function GET(request: Request) {
  const programId = new URL(request.url).searchParams.get("programId");
  if (!programId) return NextResponse.json({ role: null });

  const uid = await currentUserId();
  if (!uid) return NextResponse.json({ role: null });

  const role = await getStore().getRole(programId, uid);
  return NextResponse.json({ role });
}
