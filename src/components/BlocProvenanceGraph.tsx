"use client";

import type { Bloc } from "@/types";

// Petit graphe en tête de bloc : part des mesures « piochées » de chaque
// programme source, sur le total des mesures du bloc, plus un segment
// « Original » pour les mesures propres (ou détachées après renommage).
// Les mesures ne sont jamais additionnées comme un chiffrage — on compte
// seulement leur PROVENANCE (métadonnée), c'est une statistique de composition.

const ORIGINAL = "__original__";

// Palette de repère pour les segments (distincte des couleurs de capitaux).
const PALETTE = ["#3d6685", "#9a7b2e", "#7a5b8f", "#4f7a5b", "#a8724b", "#93463c"];
const ORIGINAL_COLOR = "#cbc7bf";

export function BlocProvenanceGraph({ bloc }: { bloc: Bloc }) {
  const counts = new Map<string, number>();
  let total = 0;
  for (const c of bloc.chapters) {
    for (const it of c.intentions) {
      for (const m of it.measures) {
        total += 1;
        const key = m.copiedFrom?.programTitle ?? ORIGINAL;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }

  if (total === 0) return null;

  // Programmes sources triés par part décroissante, « Original » toujours en fin.
  const sources = [...counts.entries()]
    .filter(([k]) => k !== ORIGINAL)
    .sort((a, b) => b[1] - a[1]);
  const originalCount = counts.get(ORIGINAL) ?? 0;

  const segments = [
    ...sources.map(([label, n], i) => ({
      label,
      n,
      color: PALETTE[i % PALETTE.length],
    })),
    ...(originalCount > 0
      ? [{ label: "Original", n: originalCount, color: ORIGINAL_COLOR }]
      : []),
  ];

  const pct = (n: number) => Math.round((n / total) * 100);
  const piochees = total - originalCount;

  return (
    <div className="mb-4 rounded-card border border-trait bg-surface p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="label">Provenance des mesures</span>
        <span className="text-xs text-encre-muted">
          {piochees}/{total} piochée{piochees > 1 ? "s" : ""} · {total} mesure
          {total > 1 ? "s" : ""}
        </span>
      </div>

      <div
        className="flex h-3 w-full overflow-hidden rounded-full"
        role="img"
        aria-label={`Répartition de la provenance des mesures du bloc ${bloc.title}`}
      >
        {segments.map((s) => (
          <div
            key={s.label}
            style={{ width: `${(s.n / total) * 100}%`, backgroundColor: s.color }}
            title={`${s.label} — ${pct(s.n)}%`}
          />
        ))}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-encre-soft">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: s.color }}
            />
            <span className={s.label === "Original" ? "text-encre-muted" : ""}>
              {s.label === "Original" ? "Original" : `⧉ ${s.label}`}
            </span>
            <span className="tabular-nums text-encre-muted">{pct(s.n)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
