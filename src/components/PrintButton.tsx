"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn btn-primary px-4 py-2 text-sm"
    >
      ⎙ Imprimer / Enregistrer en PDF
    </button>
  );
}
