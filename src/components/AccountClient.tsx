"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  deleteAccountAction,
  updateDisplayNameAction,
} from "@/app/parametres/compte/actions";

export function AccountClient({
  initialName,
  email,
  privateProgramsCount,
  publicProgramsCount,
}: {
  initialName: string;
  email: string;
  privateProgramsCount: number;
  publicProgramsCount: number;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [saving, startSaving] = useTransition();
  const [feedback, setFeedback] = useState<{ ok?: string; err?: string } | null>(null);

  const [confirmText, setConfirmText] = useState("");
  const [deleting, startDeleting] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startSaving(async () => {
      try {
        const res = await updateDisplayNameAction({ name });
        if (!res.ok) {
          setFeedback({ err: res.error });
        } else {
          setName(res.name);
          setFeedback({ ok: "✓ Nom d'affichage mis à jour." });
          router.refresh();
        }
      } catch {
        setFeedback({ err: "Impossible d'enregistrer pour le moment." });
      }
    });
  }

  function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeleteError(null);
    startDeleting(async () => {
      try {
        const res = await deleteAccountAction({ confirmation: confirmText });
        if (res && !res.ok) {
          setDeleteError(res.error);
        }
      } catch (err) {
        // Next.js redirect() lève une erreur interne NEXT_REDIRECT qu'il ne faut pas avaler
        if (
          err &&
          typeof err === "object" &&
          "digest" in err &&
          typeof (err as { digest?: unknown }).digest === "string" &&
          (err as { digest: string }).digest.startsWith("NEXT_REDIRECT")
        ) {
          throw err;
        }
        setDeleteError("Erreur lors de la suppression du compte.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <section className="card space-y-4 p-5">
        <div>
          <h2 className="text-base font-semibold">Profil public</h2>
          <p className="mt-0.5 text-xs text-encre-muted">
            Ce nom apparaît sur vos programmes, propositions, débats et commentaires.
          </p>
        </div>

        <form onSubmit={handleSaveName} className="space-y-3">
          <div>
            <label htmlFor="account-email" className="label mb-1 block">
              Adresse email (privée)
            </label>
            <input
              id="account-email"
              type="email"
              value={email}
              disabled
              className="field bg-creme-100 text-encre-muted"
            />
          </div>

          <div>
            <label htmlFor="account-name" className="label mb-1 block">
              Nom d&apos;affichage
            </label>
            <input
              id="account-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field"
              placeholder="Votre prénom, nom ou pseudo"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving || name.trim().length < 2}
              className="btn btn-primary px-4 py-2 text-xs"
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
            {feedback?.ok && (
              <span className="text-xs font-medium text-verifie">{feedback.ok}</span>
            )}
            {feedback?.err && (
              <span className="text-xs font-medium text-conteste">{feedback.err}</span>
            )}
          </div>
        </form>
      </section>

      <section className="card space-y-4 border-conteste/40 p-5">
        <div>
          <h2 className="text-base font-semibold text-conteste">
            Supprimer mon compte (RGPD)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-encre-muted">
            Cette action est <b>irréversible</b>. Elle efface définitivement votre
            adresse email, votre nom, vos connexions OAuth, vos clés API, vos
            notifications, vos étoiles, vos simulations citoyennes
            {privateProgramsCount > 0
              ? ` ainsi que vos ${privateProgramsCount} brouillon${privateProgramsCount > 1 ? "s" : ""} privé${privateProgramsCount > 1 ? "s" : ""}`
              : ""}
            .
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-encre-muted">
            {publicProgramsCount > 0
              ? `Vos ${publicProgramsCount} programme${publicProgramsCount > 1 ? "s" : ""} public${publicProgramsCount > 1 ? "s" : ""} et vos contributions publiques déjà publiées `
              : "Si vous avez publié des contributions dans des débats ou programmes publics, elles "}
            restent dans l&apos;historique public sous l&apos;identité anonymisée{" "}
            <b>« Compte supprimé »</b> (zéro donnée personnelle conservée).
          </p>
        </div>

        <form onSubmit={handleDeleteAccount} className="space-y-3">
          <div>
            <label htmlFor="delete-confirm" className="label mb-1 block">
              Tapez SUPPRIMER pour confirmer
            </label>
            <input
              id="delete-confirm"
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="SUPPRIMER"
              className="field max-w-xs font-mono text-xs"
            />
          </div>

          {deleteError && (
            <p className="text-xs font-medium text-conteste">{deleteError}</p>
          )}

          <button
            type="submit"
            disabled={deleting || confirmText.trim().toUpperCase() !== "SUPPRIMER"}
            className="btn border-conteste text-conteste hover:bg-conteste hover:text-creme-50 disabled:opacity-40"
          >
            {deleting ? "Suppression en cours…" : "Supprimer définitivement mon compte"}
          </button>
        </form>
      </section>
    </div>
  );
}
