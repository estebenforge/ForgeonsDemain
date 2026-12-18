"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { publishVersionAction } from "@/app/(app)/editeur/[programId]/actions";

export interface VersionOption {
  id: string;
  label: string;
}

export function VersionCompareSelector({
  slug,
  options,
  initialFrom,
  initialTo,
}: {
  slug: string;
  options: VersionOption[];
  initialFrom: string;
  initialTo: string;
}) {
  const router = useRouter();
  const [fromId, setFromId] = useState(initialFrom);
  const [toId, setToId] = useState(initialTo);

  if (options.length < 2) return null;

  function applyCompare() {
    if (fromId === toId) return;
    router.push(
      `/programme/${slug}/versions?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`,
    );
  }

  return (
    <div className="card p-4">
      <div className="label mb-2">Comparer deux versions (Diff A ↔ B)</div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <div className="mb-1 text-[11px] text-encre-muted">Version A (base)</div>
          <select
            className="field text-sm"
            value={fromId}
            onChange={(e) => setFromId(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="pb-2 text-encre-ghost">→</div>
        <div>
          <div className="mb-1 text-[11px] text-encre-muted">Version B (cible)</div>
          <select
            className="field text-sm"
            value={toId}
            onChange={(e) => setToId(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={fromId === toId}
          onClick={applyCompare}
          className="btn btn-primary px-4 py-2 text-xs disabled:opacity-50"
        >
          Comparer A ↔ B
        </button>
      </div>
    </div>
  );
}

export function PublishVersionButton({
  programId,
  slug,
  versionId,
  isCurrentPublished,
}: {
  programId: string;
  slug: string;
  versionId: string;
  isCurrentPublished: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (isCurrentPublished) {
    return (
      <span className="rounded-full border border-verifie/40 bg-verifie/10 px-2.5 py-1 text-xs text-verifie">
        ◎ Version publiée
      </span>
    );
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        startTransition(async () => {
          await publishVersionAction({ programId, slug, versionId });
          router.refresh();
        });
      }}
      className="btn px-3 py-1.5 text-xs"
    >
      {pending ? "Publication…" : "Publier cette version"}
    </button>
  );
}
