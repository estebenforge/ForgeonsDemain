"use client";

import { useState } from "react";

// Toile d'araignée interactive : officiel toujours affiché + overlays citoyens
// sélectionnables. Chaque axe est normalisé SÉPARÉMENT sur l'ensemble des datasets
// visibles (le max absolu sur cet axe = 1.0). Pas de compensation entre axes.
export interface RadarDataset {
  id: string;
  label: string;
  co2?: number;
  sols?: number;
  biodiversite?: number; // absent des simulations citoyennes
  eau?: number;
}

const COLORS = [
  "#3b82f6", // bleu
  "#f59e0b", // ambre
  "#10b981", // vert
  "#f43f5e", // rose
  "#8b5cf6", // violet
];

export function EmpreinteRadarClient({
  officialDataset,
  citizenDatasets,
}: {
  officialDataset: RadarDataset;
  citizenDatasets: RadarDataset[];
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const activeCitizens = citizenDatasets.filter((d) => selected.has(d.id));
  const allDatasets: (RadarDataset & { isOfficial: boolean })[] = [
    { ...officialDataset, isOfficial: true },
    ...activeCitizens.map((d) => ({ ...d, isOfficial: false })),
  ];

  // Axes dans l'ordre : CO₂ (haut), Sols (droite), Biodiv (bas), Eau (gauche)
  const AXES = [
    { key: "co2" as const, label: "CO₂", angle: -90 },
    { key: "sols" as const, label: "Sols m²", angle: 0 },
    { key: "biodiversite" as const, label: "Biodiv.", angle: 90 },
    { key: "eau" as const, label: "Eau", angle: 180 },
  ];

  // Normalisation par axe : max(|v|) sur tous les datasets actifs
  function maxFor(key: keyof Omit<RadarDataset, "id" | "label">) {
    let m = 0;
    for (const d of allDatasets) {
      const v = d[key];
      if (v !== undefined) m = Math.max(m, Math.abs(v));
    }
    return m || 1;
  }

  const maxes = {
    co2: maxFor("co2"),
    sols: maxFor("sols"),
    biodiversite: maxFor("biodiversite"),
    eau: maxFor("eau"),
  };

  const SIZE = 240;
  const C = SIZE / 2;
  const R = C - 34;

  function pt(angleDeg: number, ratio: number) {
    const a = (angleDeg * Math.PI) / 180;
    return [C + Math.cos(a) * R * ratio, C + Math.sin(a) * R * ratio] as const;
  }

  function polygonFor(dataset: RadarDataset) {
    return AXES.map((ax) => {
      const v = dataset[ax.key];
      // Biodiversité absent des citoyens : centre (0)
      const ratio = v !== undefined ? Math.min(Math.abs(v) / maxes[ax.key], 1.2) : 0;
      return pt(ax.angle, ratio).join(",");
    }).join(" ");
  }

  return (
    <div>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="mx-auto h-60 w-60">
        {/* Grille */}
        {[0.25, 0.5, 0.75, 1].map((g) => (
          <polygon
            key={g}
            points={AXES.map((ax) => pt(ax.angle, g).join(",")).join(" ")}
            fill="none"
            stroke="#e6e3dd"
            strokeWidth={1}
          />
        ))}
        {AXES.map((ax) => {
          const [x, y] = pt(ax.angle, 1);
          return <line key={ax.key} x1={C} y1={C} x2={x} y2={y} stroke="#e6e3dd" />;
        })}

        {/* Datasets citoyens (derrière l'officiel) */}
        {activeCitizens.map((d, i) => (
          <polygon
            key={d.id}
            points={polygonFor(d)}
            fill={`${COLORS[i % COLORS.length]}22`}
            stroke={COLORS[i % COLORS.length]}
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
        ))}

        {/* Officiel (au premier plan) */}
        <polygon
          points={polygonFor(officialDataset)}
          fill="rgba(29,28,26,0.07)"
          stroke="#1d1c1a"
          strokeWidth={2}
        />

        {/* Labels d'axes */}
        {AXES.map((ax) => {
          const [x, y] = pt(ax.angle, 1.17);
          return (
            <text
              key={ax.key}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-encre-muted font-mono text-[9px]"
            >
              {ax.label}
            </text>
          );
        })}
      </svg>

      {/* Légende */}
      <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs">
        <LegendItem color="#1d1c1a" label="Officiel" dashed={false} />
        {activeCitizens.map((d, i) => (
          <LegendItem key={d.id} color={COLORS[i % COLORS.length]} label={d.label} dashed />
        ))}
      </div>

      {/* Sélecteur de simulations citoyennes */}
      {citizenDatasets.length > 0 && (
        <div className="mt-4 border-t border-trait pt-3">
          <div className="label mb-2 text-[10px]">Superposer des simulations</div>
          <div className="space-y-1.5">
            {citizenDatasets.map((d, i) => {
              const checked = selected.has(d.id);
              return (
                <label key={d.id} className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(d.id)}
                    className="rounded"
                  />
                  <span
                    className="inline-block h-2 w-4 shrink-0 rounded"
                    style={{ background: COLORS[i % COLORS.length], opacity: 0.7 }}
                  />
                  <span className="truncate text-encre-soft">{d.label}</span>
                  {d.biodiversite === undefined && (
                    <span className="text-[10px] text-encre-ghost">(biodiv. nd)</span>
                  )}
                </label>
              );
            })}
          </div>
        </div>
      )}

      <p className="mt-3 text-center text-xs text-conteste">
        ⚠ l&apos;aire n&apos;est PAS un score — axes indépendants, aucune compensation.
      </p>
    </div>
  );
}

function LegendItem({
  color,
  label,
  dashed,
}: {
  color: string;
  label: string;
  dashed: boolean;
}) {
  return (
    <span className="flex items-center gap-1">
      <svg width={20} height={8}>
        <line
          x1={0}
          y1={4}
          x2={20}
          y2={4}
          stroke={color}
          strokeWidth={2}
          strokeDasharray={dashed ? "4 2" : undefined}
        />
      </svg>
      <span className="text-encre-muted">{label}</span>
    </span>
  );
}
