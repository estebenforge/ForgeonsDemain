import type { EcologieResult } from "@/lib/chiffrage";

// Toile d'araignée à 4 axes (un par capital), chacun normalisé SÉPARÉMENT.
// ⚠ L'aire du polygone n'est PAS un score — aucune compensation entre axes.
// Sert uniquement à superposer des évaluations pour les comparer d'un coup d'œil.
export function RadarCapitaux({ eco }: { eco: EcologieResult }) {
  const size = 240;
  const c = size / 2;
  const r = c - 34;

  // Ordre : CO₂ (haut), Sols (droite), Biodiv. (bas), Eau (gauche).
  const axes = [
    { key: "co2", label: "CO₂", angle: -90 },
    { key: "sols", label: "Sols m²", angle: 0 },
    { key: "biodiversite", label: "Biodiv.", angle: 90 },
    { key: "eau", label: "Eau", angle: 180 },
  ] as const;

  const point = (angleDeg: number, ratio: number) => {
    const a = (angleDeg * Math.PI) / 180;
    return [c + Math.cos(a) * r * ratio, c + Math.sin(a) * r * ratio] as const;
  };

  const officiel = axes
    .map((ax) => {
      const cap = eco.capitaux[ax.key];
      const ratio = cap.trajectoire[0]?.value ?? 0.4;
      return point(ax.angle, ratio).join(",");
    })
    .join(" ");

  // Repère de comparaison (illustratif : une évaluation indépendante superposée).
  const reference = axes.map((ax) => point(ax.angle, 0.6).join(",")).join(" ");

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto h-60 w-60">
      {[0.25, 0.5, 0.75, 1].map((g) => (
        <polygon
          key={g}
          points={axes.map((ax) => point(ax.angle, g).join(",")).join(" ")}
          fill="none"
          stroke="#e6e3dd"
          strokeWidth={1}
        />
      ))}
      {axes.map((ax) => {
        const [x, y] = point(ax.angle, 1);
        return <line key={ax.key} x1={c} y1={c} x2={x} y2={y} stroke="#e6e3dd" />;
      })}
      {/* Évaluation indépendante (pointillés) */}
      <polygon
        points={reference}
        fill="none"
        stroke="#3d6685"
        strokeWidth={1.5}
        strokeDasharray="4 3"
      />
      {/* Chiffrage officiel du candidat (plein) */}
      <polygon
        points={officiel}
        fill="rgba(29,28,26,0.06)"
        stroke="#1d1c1a"
        strokeWidth={2}
      />
      {axes.map((ax) => {
        const [x, y] = point(ax.angle, 1.16);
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
  );
}
