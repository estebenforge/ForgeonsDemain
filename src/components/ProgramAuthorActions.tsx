"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import type { Role } from "@/types";
import { deleteProgramAction } from "@/app/actions";

// Actions réservées aux membres autorisés, sur la page publique (statique) :
//   - « Éditer » pour propriétaire OU collaborateur (canEdit) ;
//   - « Supprimer » uniquement pour le propriétaire.
// Le rôle est résolu côté client (session) pour garder la page en SSG ; le vrai
// contrôle d'accès reste côté serveur dans les Server Actions.
export function ProgramAuthorActions({
  programId,
  slug,
}: {
  programId: string;
  slug: string;
}) {
  const [role, setRole] = useState<Role | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    fetch(`/api/my-role?programId=${encodeURIComponent(programId)}`)
      .then((r) => r.json())
      .then((d) => setRole(d?.role ?? null))
      .catch(() => setRole(null));
  }, [programId]);

  const canEdit = role === "proprietaire" || role === "collaborateur";
  const isOwner = role === "proprietaire";

  if (!canEdit) return null;

  return (
    <>
      <Link href={`/editeur/${programId}`} className="btn btn-primary">
        ✎ Éditer le programme
      </Link>

      {isOwner &&
        (confirming ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-conteste-border bg-conteste-bg/40 p-1.5 text-xs">
            <span className="text-conteste">Supprimer définitivement&nbsp;?</span>
            <button
              onClick={() =>
                startTransition(() => deleteProgramAction({ programId, slug }))
              }
              disabled={pending}
              className="btn border-conteste-border px-2 py-1 text-xs text-conteste disabled:opacity-40"
            >
              {pending ? "Suppression…" : "Oui, supprimer"}
            </button>
            <button
              onClick={() => setConfirming(false)}
              className="btn px-2 py-1 text-xs"
            >
              Annuler
            </button>
          </span>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            className="btn text-conteste"
            title="Supprimer définitivement ce programme"
          >
            🗑 Supprimer
          </button>
        ))}
    </>
  );
}
