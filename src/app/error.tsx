"use client";

import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-6 text-center">
      <div className="label text-conteste">Erreur inattendue</div>
      <h1 className="mt-2 text-2xl font-semibold">Une erreur s&apos;est produite</h1>
      <p className="mt-2 text-sm text-encre-muted">
        Nous n&apos;avons pas pu afficher cette page pour le moment. Vous pouvez réessayer ou
        revenir à l&apos;accueil.
      </p>
      {error?.digest && (
        <p className="mt-2 font-mono text-[11px] text-encre-ghost">
          Référence : {error.digest}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="btn btn-primary">
          ↻ Réessayer
        </button>
        <Link href="/decouvrir" className="btn">
          ← Retour à la découverte
        </Link>
      </div>
    </main>
  );
}
