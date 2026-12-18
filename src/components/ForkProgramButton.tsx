"use client";

import { useState, useTransition } from "react";
import { forkProgramAction } from "@/app/actions";

export function ForkProgramButton({
  sourceSlug,
  forksCount,
}: {
  sourceSlug: string;
  forksCount: number;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onFork() {
    setError(null);
    startTransition(async () => {
      const res = await forkProgramAction({ sourceSlug });
      if (res && !res.ok) setError(res.error);
    });
  }

  return (
    <div className="inline-flex flex-col items-start">
      <button
        type="button"
        disabled={pending}
        onClick={onFork}
        className="btn"
        title="Créer votre propre copie éditable indépendante de ce programme"
      >
        {pending ? "Fork en cours…" : `⑂ Forker (${forksCount})`}
      </button>
      {error && <span className="mt-1 text-[11px] text-conteste">{error}</span>}
    </div>
  );
}
