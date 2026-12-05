import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import type { PremiersJoursPhase } from "@/types";

export const dynamic = "force-static";

export async function generateStaticParams() {
  const store = getStore();
  const programs = await store.listPrograms();
  return programs
    .filter((p) => p.premiersJours)
    .map((p) => ({ slug: p.slug }));
}

const PHASES: { key: PremiersJoursPhase; titre: string; sous: string }[] = [
  { key: "jour-1", titre: "Jour 1", sous: "décrets & signaux immédiats" },
  { key: "semaine-1", titre: "Semaine 1", sous: "lancements & saisines" },
  { key: "cent-jours", titre: "100 jours", sous: "textes structurants" },
];

// Cumul indicatif de la séquence — toujours 5 chiffres séparés (jamais fusionnés).
const CUMUL = [
  { label: "Budget engagé", value: "− 1,3 Md", cls: "" },
  { label: "CO₂", value: "− 4 Mt", cls: "text-capital-co2" },
  { label: "Sols", value: "− 300 ha", cls: "text-capital-sols" },
  { label: "Biodiversité", value: "+", cls: "text-capital-biodiv" },
  { label: "Eau", value: "≈", cls: "text-capital-eau" },
];

// Écran 07 — Premiers jours de mandat / séquence de démarrage.
export default async function PremiersJoursPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const store = getStore();
  const program = await store.getProgramBySlug(slug);
  if (!program) notFound();
  if (!program.premiersJours) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-6xl px-6 py-8">
          <div className="label">
            <Link href={`/programme/${slug}`} className="hover:underline">
              {program.title}
            </Link>{" "}
            / premiers jours
          </div>
          <h1 className="mt-1 text-2xl font-semibold">Premiers jours de mandat</h1>
          <div className="mt-6 card p-6 text-sm text-encre-soft">
            <p className="font-medium">Aucune séquence de démarrage définie.</p>
            <p className="mt-2 text-encre-muted">
              Cette page ordonnera les mesures existantes en « Jour 1 / Semaine 1 / 100
              jours » (une vue dérivée : elle référence les mesures, ne les duplique pas).
              Le propriétaire ne l&apos;a pas encore composée.
            </p>
            <div className="mt-4">
              <Link href={`/programme/${slug}`} className="btn">
                ← Retour au programme
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  const pj = program.premiersJours;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="label">
          <Link href={`/programme/${slug}`} className="hover:underline">
            {program.title}
          </Link>{" "}
          / premiers-jours
        </div>
        <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold">
          Premiers jours de mandat
          <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs font-normal text-encre-muted">
            séquence de mesures priorisées par l&apos;auteur
          </span>
        </h1>
        <p className="mt-1 text-sm text-encre-muted">
          Un ordonnancement de mesures existantes du programme — pas de nouveau contenu.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {PHASES.map((phase) => (
            <div key={phase.key}>
              <div className="flex items-baseline gap-2">
                <h2 className="text-lg font-semibold">{phase.titre}</h2>
                <span className="text-xs text-encre-muted">{phase.sous}</span>
              </div>
              <div className="mt-3 space-y-3">
                {pj.phases[phase.key].map((item, i) => (
                  <div key={i} className="card p-4">
                    <div className="flex items-center gap-2 font-medium">
                      {item.isKey && <span className="text-or">★</span>}
                      {item.label}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-encre-muted">
                        {item.vehicule}
                      </span>
                      <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-encre-muted">
                        Bloc {item.blocLabel}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-card border border-trait bg-creme-100 p-5">
          <div className="label mb-3">
            Double chiffrage engagé sur la séquence · Indicatif
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {CUMUL.map((c) => (
              <div key={c.label}>
                <div className="label">{c.label}</div>
                <div className={`mt-1 text-lg font-semibold tabular-nums ${c.cls}`}>
                  {c.value}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-encre-muted">
            Toujours 5 chiffres séparés — l&apos;équilibre réel reste sur les pages
            Budget &amp; Empreinte.
          </p>
        </div>
      </main>
    </>
  );
}
