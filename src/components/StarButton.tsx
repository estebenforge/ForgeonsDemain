"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleStarAction } from "@/app/actions";

export function StarButton({
  slug,
  targetType,
  targetId,
  initialCount,
  initialStarred,
  compact = false,
  label,
}: {
  slug: string;
  targetType: "program" | "measure";
  targetId: string;
  initialCount: number;
  initialStarred: boolean;
  compact?: boolean;
  label?: string;
}) {
  const router = useRouter();
  const [starred, setStarred] = useState(initialStarred);
  const [count, setCount] = useState(initialCount);
  const [pending, startTransition] = useTransition();

  function onClick() {
    startTransition(async () => {
      const res = await toggleStarAction({ slug, targetType, targetId });
      if (res.ok) {
        setStarred(res.starred);
        setCount(res.count);
      } else if (res.error.includes("Connectez-vous")) {
        router.push(`/connexion?next=/programme/${encodeURIComponent(slug)}`);
      }
    });
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={onClick}
      className={
        compact
          ? `inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors ${
              starred
                ? "border-or-border bg-or-bg text-or"
                : "border-trait bg-creme-100 text-encre-soft hover:border-or-border"
            }`
          : `btn transition-colors ${
              starred ? "border-or-border bg-or-bg text-or" : ""
            }`
      }
      title={starred ? "Retirer mon étoile" : "Étoiler"}
    >
      <span className={starred ? "text-or" : "text-encre-muted"}>
        {starred ? "★" : "☆"}
      </span>
      <span className="tabular-nums">{count}</span>
      {label && <span>{starred ? "Étoilé" : label}</span>}
    </button>
  );
}
