"use client";

import { useEffect, useState, useTransition } from "react";
import type { Role } from "@/types";
import { deleteProgramAction } from "@/app/actions";

// Action de suppression réservée au propriétaire (le bouton « Éditer » vit désormais
// dans ProgramHeader pour éviter tout doublon).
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

  if (role !== "proprietaire") return null;

  return confirming ? (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-conteste-border bg-conteste-bg/40 px-2 py-1 text-xs">
      <span className="text-conteste">Supprimer définitivement&nbsp;?</span>
      <button
        onClick={() =>
          startTransition(() => deleteProgramAction({ programId, slug }))
        }
        disabled={pending}
        className="btn border-conteste-border px-2 py-0.5 text-xs text-conteste disabled:opacity-40"
      >
        {pending ? "Suppression…" : "Confirmer"}
      </button>
      <button
        onClick={() => setConfirming(false)}
        className="btn px-2 py-0.5 text-xs"
      >
        Annuler
      </button>
    </span>
  ) : (
    <button
      onClick={() => setConfirming(true)}
      className="btn px-2.5 py-1.5 text-xs text-conteste"
      title="Supprimer définitivement ce programme"
    >
      Supprimer
    </button>
  );
}
