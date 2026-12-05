import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramPagesNav } from "@/components/ProgramPagesNav";
import { DoubleChiffrage } from "@/components/DoubleChiffrage";
import { ProgramAuthorActions } from "@/components/ProgramAuthorActions";
import { ProgramBlocsView } from "@/components/ProgramBlocsView";
import { StarCount, VerifBadge } from "@/components/ui";
import { getStore } from "@/lib/db";
import { computeBudget, computeEcologie } from "@/lib/chiffrage";

export const dynamic = "force-static";

export async function generateStaticParams() {
  const store = getStore();
  const programs = await store.listPrograms();
  return programs.map((p) => ({ slug: p.slug }));
}

// Écran 02 — Vue publique d'un programme (lecture).
export default async function ProgramPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const store = getStore();
  const program = await store.getProgramBySlug(slug);
  if (!program) notFound();

  const owner = await store.getUser(program.ownerId);
  const propositions = await store.listPropositions(program.id);
  const openPropositions = propositions.filter(
    (p) => p.state === "proposee" || p.state === "en-revue",
  ).length;
  const budget = await store.getOfficialCosting(program.id, "budget");
  const eco = await store.getOfficialCosting(program.id, "ecologie");
  const solde =
    budget?.budget !== undefined
      ? computeBudget(budget.budget.postes, budget.budget.hypotheses).solde
      : 0;
  const ecoResult = eco?.ecologie
    ? computeEcologie(eco.ecologie.postes, eco.methodologyVersion)
    : null;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        {/* En-tête programme */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {owner && <VerifBadge badge={owner.badge} verified={owner.verified} />}
              <Link
                href={`/programme/${program.slug}/versions`}
                className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs text-encre-muted hover:border-encre-muted"
              >
                Public · forké {program.forks}× · v{program.version}
              </Link>
            </div>
            <h1 className="mt-2 text-3xl font-semibold">{program.title}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-encre-soft">
              {program.avantPropos}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ProgramAuthorActions programId={program.id} slug={program.slug} />
            <Link href={`/programme/${program.slug}/proposer`} className="btn">
              ✎ Proposer une modification
            </Link>
            <Link href={`/programme/${program.slug}/propositions`} className="btn">
              Propositions{openPropositions > 0 ? ` · ${openPropositions}` : ""}
            </Link>
            <button className="btn">
              <StarCount n={program.stars} className="border-0 bg-transparent p-0" /> Étoiler
            </button>
            <button className="btn">⑂ Forker</button>
            <Link href={`/programme/${program.slug}/simuler`} className="btn">
              ⊕ Chiffrer ce programme
            </Link>
          </div>
        </div>

        <ProgramBlocsView
          slug={program.slug}
          blocs={program.blocs}
          pagesNav={<ProgramPagesNav slug={program.slug} />}
          aside={
            <>
              {ecoResult && (
                <DoubleChiffrage slug={program.slug} solde={solde} eco={ecoResult} />
              )}
              {owner && (
                <div className="card p-5">
                  <div className="label">Auteur</div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-creme-300 text-encre-faint">
                      {owner.name.charAt(0)}
                    </div>
                    <div>
                      <div className="text-sm font-medium">{owner.name}</div>
                      <VerifBadge badge={owner.badge} verified={owner.verified} />
                    </div>
                  </div>
                </div>
              )}
            </>
          }
        />
      </main>
    </>
  );
}
