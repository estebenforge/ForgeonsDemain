import Link from "next/link";

const PAGES = [
  { seg: "", label: "Programme" },
  { seg: "budget", label: "Budget & Macro" },
  { seg: "empreinte", label: "Empreinte écolo" },
  { seg: "debats", label: "Débats" },
  { seg: "propositions", label: "Propositions" },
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
    <div className="flex flex-wrap items-center gap-1.5">
      {PAGES.map((p) => {
        const href = p.seg ? `/programme/${slug}/${p.seg}` : `/programme/${slug}`;
        const isActive = (active ?? "") === p.seg;
        return (
          <Link
            key={p.seg || "root"}
            href={href}
            className={`pill ${isActive ? "pill-active" : ""}`}
          >
            {p.label}
          </Link>
        );
      })}
    </div>
  );
}
