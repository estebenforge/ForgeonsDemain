import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramPagesNav } from "@/components/ProgramPagesNav";
import { getStore } from "@/lib/db";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import type { PropositionState, Role } from "@/types";
import { putToVoteAction, acceptPropositionAction, refusePropositionAction } from "./actions";

export const dynamic = "force-dynamic";

const STATE_STYLE: Record<PropositionState, string> = {
  proposee: "border-verifie-border bg-verifie-bg text-verifie",
  "en-revue": "border-encre bg-encre text-creme-50",
  "en-vote": "border-or-border bg-or-bg text-or",
  acceptee: "border-capital-biodiv bg-creme-100 text-capital-biodiv",
  refusee: "border-conteste-border bg-conteste-bg text-conteste",
  retiree: "border-trait bg-creme-300 text-encre-muted",
};
const STATE_LABEL: Record<PropositionState, string> = {
  proposee: "Proposée",
  "en-revue": "En revue",
  "en-vote": "En vote",
  acceptee: "Acceptée",
  refusee: "Refusée",
  retiree: "Retirée",
};
const KIND_LABEL: Record<string, string> = {
  "nouvelle-mesure": "Nouvelle mesure",
  "modifier-mesure": "Modifier une mesure",
  "nouvelle-intention": "Nouvelle intention",
  "modifier-sens": "Modifier « le sens »",
};

function canManage(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur" || role === "moderateur";
}
function canDecide(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur";
}

const ACTIVE: PropositionState[] = ["proposee", "en-revue", "en-vote"];

export default async function PropositionsListPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const store = getStore();
  const { program, role, userId: uid } = await requireProgramReadBySlug(slug);
  const propositions = await store.listPropositions(program.id);

  // Décompte des votes pour les propositions en-vote.
  const voteCounts: Record<string, { oui: number; non: number }> = {};
  await Promise.all(
    propositions
      .filter((p) => p.state === "en-vote")
      .map(async (p) => {
        const votes = await store.listVotes(p.id);
        voteCounts[p.id] = {
          oui: votes.filter((v) => v.vote === "oui").length,
          non: votes.filter((v) => v.vote === "non").length,
        };
      }),
  );

  const active = propositions.filter((p) => ACTIVE.includes(p.state));
  const closed = propositions.filter((p) => !ACTIVE.includes(p.state));

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">
              <Link href={`/programme/${slug}`} className="hover:underline">
                {program.title}
              </Link>{" "}
              / propositions
            </div>
            <h1 className="mt-1 text-2xl font-semibold">Propositions</h1>
          </div>
          <Link href={`/programme/${slug}/proposer`} className="btn btn-primary">
            + Proposer une modification
          </Link>
        </div>

        <div className="mt-4">
          <ProgramPagesNav slug={slug} active="propositions" />
        </div>

        {/* Propositions actives */}
        <section className="mt-6">
          <div className="label mb-2">En cours ({active.length})</div>
          <div className="card divide-y divide-trait">
            {active.length === 0 && (
              <p className="p-5 text-sm text-encre-muted">
                Aucune proposition ouverte.{" "}
                <Link href={`/programme/${slug}/proposer`} className="underline">
                  Soyez le premier à contribuer.
                </Link>
              </p>
            )}
            {active.map((p) => {
              const isOwn = uid === p.authorId;
              const canVote = canManage(role) && p.state !== "en-vote";
              const canAccept = canDecide(role);
              const showActions = canVote || canAccept;

              return (
                <div key={p.id} className="p-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <span className="mt-0.5 w-10 shrink-0 text-sm text-encre-faint">
                      #{p.number}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/programme/${slug}/propositions/${p.id}`}
                        className="text-sm font-medium hover:underline"
                      >
                        {KIND_LABEL[p.kind]} · « {p.targetLabel} »
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-encre-muted">
                        <span>{p.createdLabel}</span>
                        {p.stars ? <span>❤ {p.stars}</span> : null}
                        {p.avant && <span className="line-through opacity-60">{p.avant}</span>}
                        {p.apres && <span>→ {p.apres}</span>}
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs ${STATE_STYLE[p.state]}`}>
                      {STATE_LABEL[p.state]}
                    </span>
                  </div>

                  {/* Actions inline */}
                  {(showActions || isOwn) && (
                    <div className="mt-2 ml-13 flex flex-wrap items-center gap-2">
                      {canVote && (
                        <form action={putToVoteAction.bind(null, { id: p.id, slug })}>
                          <button className="btn px-3 py-1 text-xs border-or-border text-or hover:bg-or-bg/50">
                            ▶ Mettre au vote
                          </button>
                        </form>
                      )}
                      {canAccept && (
                        <>
                          <form action={acceptPropositionAction.bind(null, { id: p.id, slug })}>
                            <button className="btn btn-primary px-3 py-1 text-xs">
                              ✓ Accepter
                            </button>
                          </form>
                          <form action={refusePropositionAction.bind(null, { id: p.id, slug })}>
                            <button className="btn px-3 py-1 text-xs border-conteste-border text-conteste hover:bg-conteste-bg/50">
                              ✕ Refuser
                            </button>
                          </form>
                        </>
                      )}
                      <Link
                        href={`/programme/${slug}/propositions/${p.id}`}
                        className="text-xs text-encre-muted hover:underline"
                      >
                        Détail →
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Propositions fermées */}
        {closed.length > 0 && (
          <section className="mt-8">
            <div className="label mb-2">Historique ({closed.length})</div>
            <div className="card divide-y divide-trait opacity-80">
              {closed.map((p) => (
                <Link
                  key={p.id}
                  href={`/programme/${slug}/propositions/${p.id}`}
                  className="flex items-center gap-3 p-4 transition-colors hover:bg-creme-100"
                >
                  <span className="w-10 shrink-0 text-sm text-encre-faint">#{p.number}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      {KIND_LABEL[p.kind]} · « {p.targetLabel} »
                    </div>
                    <div className="text-xs text-encre-muted">{p.createdLabel}</div>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${STATE_STYLE[p.state]}`}>
                    {STATE_LABEL[p.state]}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
