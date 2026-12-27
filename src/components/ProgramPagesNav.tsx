import Link from "next/link";

// Liens vers les 4 pages dédiées d'un programme (wireframe 02, bloc « Pages »).
const PAGES = [
  { seg: "debats", label: "Débats" },
  { seg: "propositions", label: "Propositions" },
  { seg: "budget", label: "Budget" },
  { seg: "empreinte", label: "Empreinte écolo" },
  { seg: "attestations", label: "Attestations" },
  { seg: "top-mesures", label: "Top mesures" },
  { seg: "premiers-jours", label: "Premiers jours" },
  { seg: "versions", label: "Versions" },
];

export function ProgramPagesNav({
  slug,
  active,
}: {
  slug: string;
  active?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {PAGES.map((p) => (
        <Link
          key={p.seg}
          href={`/programme/${slug}/${p.seg}`}
          className={`pill ${active === p.seg ? "pill-active" : ""}`}
        >
          {p.label}
        </Link>
      ))}
    </div>
  );
}
