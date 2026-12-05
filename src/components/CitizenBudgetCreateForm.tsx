"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Link from "next/link";
import { createCitizenBudgetAction } from "@/app/(public)/programme/[slug]/simuler/actions";

export function CitizenBudgetCreateForm({
  programId,
  programSlug,
  loggedIn,
}: {
  programId: string;
  programSlug: string;
  loggedIn: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  if (!loggedIn) {
    return (
      <div className="rounded-card border border-trait bg-creme-100 p-5 text-center">
        <p className="text-sm text-encre-muted">
          Connectez-vous pour créer votre propre simulation.
        </p>
        <Link href="/connexion" className="btn btn-primary mt-3 inline-block px-4 py-2 text-sm">
          Se connecter
        </Link>
      </div>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    startTransition(async () => {
      const res = await createCitizenBudgetAction({
        programId,
        programSlug,
        title: title.trim(),
        description: description.trim() || undefined,
      });
      if (res.ok) {
        router.push(`/programme/${programSlug}/simuler/${res.id}`);
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <div className="rounded-card border border-trait bg-surface p-5">
      <div className="label mb-3">Créer ma simulation</div>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="label mb-1 block" htmlFor="cb-title">
            Titre de ma simulation
          </label>
          <input
            id="cb-title"
            type="text"
            className="field w-full"
            placeholder="ex. Ma lecture économique, Scénario de transition…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="label mb-1 block" htmlFor="cb-desc">
            Description courte (optionnel)
          </label>
          <textarea
            id="cb-desc"
            className="field w-full"
            rows={2}
            placeholder="Pourquoi cette simulation, quelle hypothèse de départ…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        {error && <p className="text-sm text-conteste">{error}</p>}
        <button
          type="submit"
          className="btn btn-primary px-4 py-2 text-sm"
          disabled={pending || !title.trim()}
        >
          {pending ? "Création…" : "Créer ma simulation →"}
        </button>
      </form>
    </div>
  );
}
