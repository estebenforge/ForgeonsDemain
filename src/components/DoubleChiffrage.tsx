import Link from "next/link";
import type { EcologieResult } from "@/lib/chiffrage";
import { formatMd } from "@/lib/format";
import { Label } from "./ui";

// Panneau « double chiffrage » de la vue publique (wireframe 02).
// € et écologie côte à côte mais JAMAIS fusionnés ; 4 capitaux séparés,
// « pas de score unique ».

const CAP_STYLE: Record<string, string> = {
  co2: "text-capital-co2",
  sols: "text-capital-sols",
  biodiversite: "text-capital-biodiv",
  eau: "text-capital-eau",
};

export function DoubleChiffrage({
  slug,
  solde,
  eco,
}: {
  slug: string;
  solde: number;
  eco: EcologieResult;
}) {
  const caps = [
    { ...eco.capitaux.co2, label: "CO₂" },
    { ...eco.capitaux.sols, label: "Sols artif." },
    { ...eco.capitaux.biodiversite, label: "Biodiversité" },
    { ...eco.capitaux.eau, label: "Eau" },
  ];
  return (
    <div className="card p-5">
      <Label>Double chiffrage</Label>
      <div className="mt-3 flex items-baseline justify-between border-b border-trait pb-3">
        <span className="text-sm text-encre-soft">Solde budget</span>
        <Link
          href={`/programme/${slug}/budget`}
          className="text-lg font-semibold tabular-nums hover:underline"
        >
          {formatMd(solde)}
        </Link>
      </div>
      <div className="mt-3 space-y-2">
        {caps.map((c) => (
          <div key={c.cle} className="flex items-baseline justify-between text-sm">
            <span className="text-encre-soft">{c.label}</span>
            <span className={`font-medium tabular-nums ${CAP_STYLE[c.cle]}`}>
              {c.display}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-encre-muted">
        4 capitaux séparés — pas de score unique.{" "}
        <Link href={`/programme/${slug}/empreinte`} className="underline">
          Empreinte écolo →
        </Link>
      </p>
    </div>
  );
}
