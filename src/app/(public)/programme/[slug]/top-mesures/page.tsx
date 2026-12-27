import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramPagesNav } from "@/components/ProgramPagesNav";
import { StarCount } from "@/components/ui";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { topMeasuresByStars, attesteCount } from "@/lib/derived";

export const dynamic = "force-dynamic";

// Écran 08 — Top mesures du programme / classement interne.
// Deux tris distincts (étoiles vs attestations), jamais fusionnés en un score.
export default async function TopMesuresPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { program } = await requireProgramReadBySlug(slug);

  const rows = topMeasuresByStars(program);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="label">
          <Link href={`/programme/${slug}`} className="hover:underline">
            {program.title}
          </Link>{" "}
          / top-mesures
        </div>
        <h1 className="mt-1 flex items-center gap-3 text-2xl font-semibold">
          Top mesures — {program.title}
          <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs font-normal text-encre-muted">
            classement des mesures de CE programme
          </span>
        </h1>

        <div className="mt-4">
          <ProgramPagesNav slug={slug} active="top-mesures" />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="label mr-1">Trier par</span>
          <span className="pill pill-active">★ Étoiles</span>
          <span className="pill">⬡ Attestations</span>
          <span className="mx-2 h-5 w-px bg-trait" />
          <span className="label mr-1">Bloc</span>
          <span className="pill pill-active">Tous</span>
          {program.blocs.slice(0, 2).map((b) => (
            <span key={b.id} className="pill">
              {b.title}
            </span>
          ))}
          <span className="pill">★ Mesures clés seulement</span>
        </div>

        <div className="card mt-4 overflow-hidden">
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
              {rows.map((mc, i) => (
                <tr key={mc.measure.id} className="border-b border-trait/60">
                  <td className="py-4 pl-4 align-top text-encre-faint">{i + 1}</td>
                  <td className="py-4">
                    <div className="flex items-center gap-2 font-medium">
                      <span className="text-or">{mc.isKey ? "★" : "–"}</span>
                      <Link
                        href={`/programme/${slug}/mesure/${mc.measure.id}`}
                        className="hover:underline"
                      >
                        {mc.measure.title}
                      </Link>
                    </div>
                    <div className="mt-0.5 text-xs text-encre-muted">
                      Bloc {mc.bloc.title} · Intention « {mc.intention.title} »
                    </div>
                  </td>
                  <td className="py-4 align-top">
                    <StarCount n={mc.measure.stars} />
                  </td>
                  <td className="py-4 pr-4 align-top">
                    <div className="flex items-center gap-1.5 text-xs">
                      {attesteCount(mc.measure) > 0 && (
                        <span className="rounded-full border border-verifie-border bg-verifie-bg px-2 py-0.5 text-verifie">
                          ⬡ {attesteCount(mc.measure)}
                        </span>
                      )}
                      {mc.measure.attestations?.conteste ? (
                        <span className="rounded-full border border-conteste-border bg-conteste-bg px-2 py-0.5 text-conteste">
                          ≠ {mc.measure.attestations.conteste}
                        </span>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-encre-muted">
          Deux colonnes distinctes : popularité (étoiles) et crédibilité (attestations)
          — jamais fusionnées en un score.
        </p>
      </main>
    </>
  );
}
