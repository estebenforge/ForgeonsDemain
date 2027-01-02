import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import { StarCount } from "@/components/ui";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { resolvePublishedProgram } from "@/lib/published";
import { topMeasuresByStars, attesteCount } from "@/lib/derived";

export const dynamic = "force-dynamic";

// Écran 08 — Top mesures du programme.
// Deux tris distincts (étoiles vs attestations), jamais fusionnés en un score.
export default async function TopMesuresPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sort?: string; bloc?: string; keyOnly?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { program: rawProgram, role } = await requireProgramReadBySlug(slug);
  const program = await resolvePublishedProgram(rawProgram);

  const sort = sp.sort === "attestations" ? "attestations" : "stars";
  const blocId = sp.bloc && program.blocs.some((b) => b.id === sp.bloc) ? sp.bloc : "";
  const keyOnly = sp.keyOnly === "1";

  let rows = topMeasuresByStars(program);
  if (blocId) rows = rows.filter((mc) => mc.bloc.id === blocId);
  if (keyOnly) rows = rows.filter((mc) => mc.isKey);
  if (sort === "attestations") {
    rows = [...rows].sort(
      (a, b) =>
        attesteCount(b.measure) - attesteCount(a.measure) ||
        b.measure.stars - a.measure.stars,
    );
  }

  function buildUrl(next: { sort?: string; bloc?: string; keyOnly?: boolean }) {
    const q = new URLSearchParams();
    const s = next.sort ?? sort;
    const b = next.bloc !== undefined ? next.bloc : blocId;
    const k = next.keyOnly !== undefined ? next.keyOnly : keyOnly;
    if (s !== "stars") q.set("sort", s);
    if (b) q.set("bloc", b);
    if (k) q.set("keyOnly", "1");
    const str = q.toString();
    return `/programme/${slug}/top-mesures${str ? `?${str}` : ""}`;
  }

  return (
    <>
      <SiteHeader />
      <ProgramHeader program={program} active="top-mesures" role={role} />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-4">
          <h1 className="text-lg font-semibold text-encre">Top mesures</h1>
          <p className="mt-0.5 text-xs text-encre-muted">
            Popularité (étoiles) et crédibilité (attestations d&apos;auditeurs) affichées séparément, sans score unique.
          </p>
        </div>

        {/* Filtres fonctionnels */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="label mr-1">Trier par</span>
          <Link
            href={buildUrl({ sort: "stars" })}
            className={`pill ${sort === "stars" ? "pill-active" : ""}`}
          >
            ★ Étoiles
          </Link>
          <Link
            href={buildUrl({ sort: "attestations" })}
            className={`pill ${sort === "attestations" ? "pill-active" : ""}`}
          >
            Attestations
          </Link>

          <span className="mx-1.5 h-4 w-px bg-trait" />
          <Link
            href={buildUrl({ keyOnly: !keyOnly })}
            className={`pill ${keyOnly ? "pill-active" : ""}`}
          >
            ★ Mesures clés seulement
          </Link>
        </div>

        {program.blocs.length > 1 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="label mr-1">Bloc</span>
            <Link
              href={buildUrl({ bloc: "" })}
              className={`pill ${!blocId ? "pill-active" : ""}`}
            >
              Tous
            </Link>
            {program.blocs.map((b) => (
              <Link
                key={b.id}
                href={buildUrl({ bloc: b.id })}
                className={`pill ${blocId === b.id ? "pill-active" : ""}`}
              >
                {b.title}
              </Link>
            ))}
          </div>
        )}

        <div className="card mt-4 overflow-hidden">
          {rows.length === 0 ? (
            <p className="p-6 text-sm text-encre-muted">
              Aucune mesure ne correspond à ces filtres.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="label border-b border-trait text-left">
                  <th className="w-10 py-3 pl-4 font-mono font-normal">#</th>
                  <th className="py-3 font-mono font-normal">Mesure</th>
                  <th className="py-3 font-mono font-normal">Popularité</th>
                  <th className="py-3 pr-4 font-mono font-normal">Crédibilité</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 100).map((mc, i) => (
                  <tr key={mc.measure.id} className="border-b border-trait/60 last:border-0">
                    <td className="py-3.5 pl-4 align-top font-mono text-xs text-encre-faint">
                      {i + 1}
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2 font-medium">
                        {mc.isKey && <span className="text-or">★</span>}
                        <Link
                          href={`/programme/${slug}/mesure/${mc.measure.id}`}
                          className="hover:underline"
                        >
                          {mc.measure.title}
                        </Link>
                      </div>
                      <div className="mt-0.5 text-xs text-encre-muted">
                        {mc.bloc.title} · {mc.intention.title}
                      </div>
                    </td>
                    <td className="py-3.5 align-top">
                      <StarCount n={mc.measure.stars} />
                    </td>
                    <td className="py-3.5 pr-4 align-top">
                      <div className="flex items-center gap-1.5 text-xs">
                        {attesteCount(mc.measure) > 0 && (
                          <span className="rounded-full border border-verifie-border bg-verifie-bg px-2 py-0.5 text-verifie">
                            Atteste · {attesteCount(mc.measure)}
                          </span>
                        )}
                        {mc.measure.attestations?.conteste ? (
                          <span className="rounded-full border border-conteste-border bg-conteste-bg px-2 py-0.5 text-conteste">
                            Conteste · {mc.measure.attestations.conteste}
                          </span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </>
  );
}
