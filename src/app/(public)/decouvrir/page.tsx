import { SiteHeader } from "@/components/SiteHeader";
import { StarCount } from "@/components/ui";
import { DiscoverList, type DiscoverRow } from "@/components/DiscoverList";
import { getStore } from "@/lib/db";
import {
  computeBudgetV2,
  formatSignedEur,
  macroLegacyToV2,
  programToCostingInputsV2,
} from "@/lib/chiffrage/v2";
import { flattenMeasures, topMeasuresByStars } from "@/lib/derived";
import { createProgramAction } from "@/app/actions";

export const dynamic = "force-dynamic";

// Écran 05 — Découverte / Accueil (uniquement les programmes publics).
export default async function DecouvrirPage() {
  const store = getStore();
  const programs = await store.listPublicPrograms();

  // Une ligne « découverte » par programme, avec un texte de recherche pré-normalisé
  // (titre + résumé + auteur + titres de mesures + titres de blocs) pour un filtre
  // côté client. Le solde reste le chiffrage d'ensemble officiel (jamais l'addition
  // des mesures) ; 0 si le programme n'a pas encore de chiffrage officiel.
  const rows: DiscoverRow[] = await Promise.all(
    programs.map(async (p) => {
      const owner = await store.getUser(p.ownerId);
      const inputs = programToCostingInputsV2(p);
      const budgetV2 = computeBudgetV2(inputs, macroLegacyToV2(p.macroBudget));
      const soldeLabel =
        budgetV2.coverage.estimatedCount > 0
          ? `${formatSignedEur(budgetV2.measuresNetBalance.annualizedAvgEur)}/an`
          : "Non chiffré";
      const measures = flattenMeasures(p);
      const haystack = [
        p.title,
        p.resume,
        owner?.name ?? "",
        ...p.blocs.map((b) => b.title),
        ...measures.map((mc) => mc.measure.title),
      ]
        .join(" ")
        .toLowerCase();
      return {
        slug: p.slug,
        title: p.title,
        resume: p.resume,
        stars: p.stars,
        forks: p.forks,
        ownerName: owner?.name,
        ownerBadge: owner?.badge,
        ownerVerified: owner?.verified,
        soldeLabel,
        nbBlocs: p.blocs.length,
        nbMesures: measures.length,
        themes: p.blocs.map((b) => b.title),
        haystack,
      };
    }),
  );

  // « Top mesures » global de la découverte : les plus étoilées, tous programmes.
  const topMeasures = programs
    .flatMap((p) => topMeasuresByStars(p))
    .sort((a, b) => b.measure.stars - a.measure.stars)
    .slice(0, 3);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          {/* Colonne programmes : recherche + liste filtrée (client) */}
          <section>
            <DiscoverList
              rows={rows}
              newButton={
                <form action={createProgramAction}>
                  <button type="submit" className="btn btn-primary whitespace-nowrap">
                    + Nouveau programme
                  </button>
                </form>
              }
            />
          </section>

          {/* Colonne top mesures */}
          <aside>
            <div className="label mb-3">Top mesures · les plus étoilées</div>
            <div className="card divide-y divide-trait">
              {topMeasures.map((mc, i) => (
                <div key={mc.measure.id} className="flex items-center gap-3 p-4">
                  <span className="w-4 text-encre-faint">{i + 1}</span>
                  <span className="text-or">{mc.isKey ? "★" : "–"}</span>
                  <span className="flex-1 text-sm">{mc.measure.title}</span>
                  <StarCount n={mc.measure.stars} />
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-encre-muted">
              Classement par étoiles (popularité) — indépendant des attestations.
            </p>
          </aside>
        </div>
      </main>
    </>
  );
}
