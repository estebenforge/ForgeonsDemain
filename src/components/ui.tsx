import type { ReactNode } from "react";
import type { Attestations, Badge } from "@/types";

// Briques d'UI partagées, fidèles aux wireframes (palette crème/encre/or/bleu/rouge).

export function VerifBadge({ badge, verified }: { badge: Badge; verified: boolean }) {
  if (badge === "anonyme") return null;
  const label =
    badge === "candidat"
      ? "Candidat vérifié"
      : badge === "expert"
        ? "Expert vérifié"
        : "Assoc. vérifiée";
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-verifie-border bg-verifie-bg px-2 py-0.5 text-xs font-medium text-verifie">
      {verified ? "✓ " : ""}
      {label}
    </span>
  );
}

/** Compteur d'étoiles = popularité (jamais validation des chiffres). */
export function StarCount({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-or-border bg-or-bg px-2 py-0.5 text-xs font-medium text-or ${className}`}
    >
      ★ {n.toLocaleString("fr-FR")}
    </span>
  );
}

/** Attestations = crédibilité (auditeurs). Atteste (bleu) / Conteste (rouge), séparés. */
export function AttestationPills({ a }: { a?: Attestations }) {
  if (!a) return null;
  return (
    <span className="inline-flex items-center gap-1.5">
      {a.atteste > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full border border-verifie-border bg-verifie-bg px-2 py-0.5 text-xs text-verifie">
          Atteste · {a.atteste}
        </span>
      )}
      {a.conteste > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full border border-conteste-border bg-conteste-bg px-2 py-0.5 text-xs text-conteste">
          Conteste · {a.conteste}
        </span>
      )}
    </span>
  );
}

export function KeyMeasureTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-or-border bg-or-bg px-2 py-0.5 text-xs font-medium text-or">
      ★ Mesure clé
    </span>
  );
}

/** Étiquette « Indicatif » systématique sur tout chiffrage par mesure. */
export function IndicatifTag() {
  return (
    <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[11px] font-medium text-encre-muted">
      Indicatif
    </span>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="label">{children}</div>;
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`card ${className}`}>{children}</div>;
}
