"use client";

// Bouton de suppression avec confirmation à deux temps (clic → « Confirmer ? »).
// Pas de fenêtre modale bloquante : plus fluide et réversible tant qu'on n'a pas
// confirmé.
import { useState } from "react";

export function DeleteButton({
  label,
  onDelete,
}: {
  label: string;
  onDelete: () => void;
}) {
  const [armed, setArmed] = useState(false);

  if (!armed) {
    return (
      <button
        onClick={() => setArmed(true)}
        className="btn border-conteste-border text-conteste hover:border-conteste"
      >
        Supprimer
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-xs text-encre-muted">Supprimer {label} ?</span>
      <button onClick={() => setArmed(false)} className="btn px-2.5 py-1.5 text-xs">
        Annuler
      </button>
      <button
        onClick={onDelete}
        className="btn border-conteste bg-conteste px-2.5 py-1.5 text-xs text-creme-50 hover:bg-conteste"
      >
        Confirmer
      </button>
    </span>
  );
}
