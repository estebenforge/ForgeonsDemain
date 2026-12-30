import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import { AttestationPills } from "@/components/ui";
import { getStore } from "@/lib/db";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { evaluateVoteStatus } from "@/lib/votes";
import type { PropositionState, Role } from "@/types";
import {
  acceptPropositionAction,
  putToVoteAction,
  refusePropositionAction,
  retirePropositionAction,
} from "../actions";
import { VoteBoutons } from "@/components/VoteBoutons";

export const dynamic = "force-dynamic";

// Machine à états affichée : proposee → en-revue → en-vote → acceptee / refusee
const STEPPER_STATES: { key: PropositionState; label: string }[] = [
  { key: "proposee", label: "Proposée" },
  { key: "en-revue", label: "En revue" },
  { key: "en-vote", label: "En vote" },
];

const STATE_STYLE: Record<PropositionState, string> = {
  proposee: "border-verifie-border bg-verifie-bg text-verifie",
  "en-revue": "border-encre bg-encre/10 text-encre",
  "en-vote": "border-or-border bg-or-bg text-or",
  acceptee: "border-capital-biodiv bg-creme-100 text-capital-biodiv",
  refusee: "border-conteste-border bg-conteste-bg text-conteste",
  retiree: "border-trait bg-creme-300 text-encre-muted",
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

export default async function PropositionPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  const store = getStore();
  const { program, role, userId: uid } = await requireProgramReadBySlug(slug);
  const prop = await store.getProposition(id);
  if (!prop || prop.programId !== program.id) notFound();

  const author = await store.getUser(prop.authorId);

  // Votes (pertinents seulement quand en-vote, mais on charge toujours pour affichage).
  const [votes, myVote] = await Promise.all([
    store.listVotes(prop.id),
    uid ? store.getUserVote(prop.id, uid) : Promise.resolve(null),
  ]);
  const ouiCount = votes.filter((v) => v.vote === "oui").length;
  const nonCount = votes.filter((v) => v.vote === "non").length;
  const voteEval = evaluateVoteStatus(votes, program.governance, prop.voteClosesAt);
  const isMember = !!role;

  const isAuthor = uid === prop.authorId;
  const open = ACTIVE.includes(prop.state);
  const canVote = canManage(role) && prop.state !== "en-vote" && open;
  const canAct = canDecide(role) && open;

  // Détermine la position de l'état courant dans la machine.
  const statePos = (s: PropositionState) => {
    const idx = STEPPER_STATES.findIndex((x) => x.key === s);
    if (idx !== -1) return idx;
    if (s === "acceptee" || s === "refusee") return STEPPER_STATES.length;
    return -1;
  };
  const currentPos = statePos(prop.state);

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="propositions"
        role={role}
        subCrumb={{
          backHref: `/programme/${slug}/propositions`,
          backLabel: "Propositions",
          label: `#${prop.number}`,
        }}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-3">
          <Link
            href={`/programme/${slug}/propositions`}
            className="text-xs text-encre-muted hover:text-encre hover:underline"
          >
            ← Retour aux propositions
          </Link>
        </div>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
          Proposition #{prop.number}
          <span className="text-base font-normal text-encre-muted">
            {KIND_LABEL[prop.kind]} · « {prop.targetLabel} »
          </span>
        </h1>

        {/* Machine à états */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {STEPPER_STATES.map((s) => {
            const pos = statePos(s.key);
            const active = s.key === prop.state;
            const done = currentPos > pos;
            return (
              <span key={s.key} className="flex items-center gap-2">
                <span
                  className={`rounded-full border px-3 py-1 text-xs ${
                    active
                      ? STATE_STYLE[prop.state]
                      : done
                        ? "border-trait bg-creme-300 text-encre-soft"
                        : "border-trait bg-surface text-encre-muted"
                  }`}
                >
                  {s.label}
                </span>
                <span className="text-encre-ghost">→</span>
              </span>
            );
          })}
          {/* Terminal : Acceptée ou Refusée */}
          <span className="flex items-center gap-2">
            <span
              className={`rounded-full border px-3 py-1 text-xs ${
                prop.state === "acceptee"
                  ? STATE_STYLE["acceptee"]
                  : prop.state === "refusee"
                    ? STATE_STYLE["refusee"]
                    : "border-trait bg-surface text-encre-muted"
              }`}
            >
              Acceptée / Refusée
            </span>
          </span>
          {prop.state === "retiree" && (
            <span className={`rounded-full border px-3 py-1 text-xs ${STATE_STYLE["retiree"]}`}>
              Retirée par l&apos;auteur
            </span>
          )}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Colonne gauche : contenu de la proposition */}
          <section className="card p-5">
            <div className="label">Modification proposée</div>
            <div className="mt-3 rounded-lg border border-trait bg-creme-100 p-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-xs text-encre-muted">Avant</div>
                  <div className="text-encre-soft line-through">{prop.avant ?? "—"}</div>
                </div>
                <div>
                  <div className="text-xs text-encre-muted">Après</div>
                  <div className="font-medium">{prop.apres ?? "—"}</div>
                </div>
              </div>
            </div>
            {prop.impact && (
              <div className="mt-3 rounded-lg border border-trait p-3 text-sm">
                <div className="label mb-1">Impact indicatif</div>
                <div className="tabular-nums text-encre-soft">{prop.impact}</div>
              </div>
            )}

            {/* Crédibilité */}
            <div className="mt-3">
              <div className="label mb-1">Crédibilité</div>
              <AttestationPills a={prop.attestations} />
              {prop.stars ? (
                <div className="mt-1 text-xs text-encre-muted">★ {prop.stars} soutiens</div>
              ) : null}
            </div>

            {/* Auteur + retrait */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm">
                Proposé par <b>{author?.name ?? "?"}</b>
                <div className="text-xs text-encre-muted">{prop.createdLabel}</div>
              </div>
              {isAuthor && open && (
                <form action={retirePropositionAction.bind(null, { id: prop.id, slug })}>
                  <button className="btn border-conteste-border px-3 py-1.5 text-xs text-conteste">
                    Retirer
                  </button>
                </form>
              )}
            </div>
          </section>

          {/* Colonne droite : décisions */}
          <section className="card bg-creme-100 p-5">
            <div className="label">Décision</div>
            <p className="mt-2 text-xs text-encre-muted">
              Pas de fusion automatique — un collaborateur ou propriétaire décide.
            </p>

            {open ? (
              <div className="mt-4 space-y-3">
                {/* Mettre au vote */}
                {canVote && (
                  <div>
                    <div className="text-xs text-encre-soft mb-1">
                      Mettre au vote pour recueillir l&apos;avis des contributeurs :
                    </div>
                    <form action={putToVoteAction.bind(null, { id: prop.id, slug })}>
                      <button className="btn w-full border-or-border px-3 py-2 text-sm text-or hover:bg-or-bg/50">
                        ▶ Mettre au vote
                      </button>
                    </form>
                  </div>
                )}
                {prop.state === "en-vote" && (
                  <div className="space-y-3">
                    <div
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        voteEval.thresholdMet
                          ? "border-verifie/40 bg-verifie/10 text-verifie"
                          : "border-or-border bg-or-bg/30 text-or"
                      }`}
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span>
                          {voteEval.thresholdMet
                            ? "✓ Seuil atteint — prête pour décision humaine"
                            : "Vote en cours"}
                        </span>
                        <span>{voteEval.summaryLabel}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-creme-200">
                        <div
                          className={`h-full transition-all ${
                            voteEval.thresholdMet ? "bg-verifie" : "bg-or"
                          }`}
                          style={{ width: `${voteEval.progressPercent}%` }}
                        />
                      </div>
                      {prop.voteClosesAt && (
                        <div className="mt-1 text-[11px] opacity-80">
                          {voteEval.expired ? "Clôturé le " : "Clôture le "}
                          {new Date(prop.voteClosesAt).toLocaleDateString("fr-FR")}
                        </div>
                      )}
                    </div>
                    <VoteBoutons
                      propositionId={prop.id}
                      programId={program.id}
                      slug={slug}
                      initialOui={ouiCount}
                      initialNon={nonCount}
                      initialMyVote={myVote}
                      isMember={isMember}
                    />
                  </div>
                )}

                {/* Accepter / Refuser */}
                {canAct ? (
                  <div>
                    <div className="text-xs text-encre-soft mb-1">
                      Décision directe :
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <form action={acceptPropositionAction.bind(null, { id: prop.id, slug })}>
                        <button className="btn btn-primary w-full py-2 text-sm">
                          ✓ Accepter
                        </button>
                      </form>
                      <form action={refusePropositionAction.bind(null, { id: prop.id, slug })}>
                        <button className="btn w-full border-conteste-border py-2 text-sm text-conteste hover:bg-conteste-bg/50">
                          ✕ Refuser
                        </button>
                      </form>
                    </div>
                  </div>
                ) : (
                  !canVote && (
                    <p className="rounded-lg border border-trait bg-surface p-3 text-xs text-encre-muted">
                      Seuls les collaborateurs et propriétaires peuvent prendre une décision.
                    </p>
                  )
                )}
              </div>
            ) : (
              <div className="mt-4">
                <p className="rounded-lg border border-trait bg-surface p-3 text-sm">
                  Décision finale :{" "}
                  <b>
                    {prop.state === "acceptee"
                      ? "✓ Acceptée"
                      : prop.state === "refusee"
                        ? "✕ Refusée"
                        : "Retirée par l'auteur"}
                  </b>
                </p>
                {prop.state === "acceptee" && prop.payload && (
                  <p className="mt-2 text-xs text-encre-muted">
                    Le contenu a été appliqué à l&apos;arbre du programme.
                  </p>
                )}
                {prop.refusalReason && (
                  <p className="mt-2 rounded-lg border border-conteste/30 bg-conteste/5 p-3 text-xs text-conteste">
                    <b>Motif :</b> {prop.refusalReason}
                  </p>
                )}
                {votes.length > 0 && (
                  <div className="mt-3 rounded-lg border border-trait bg-surface p-3 text-xs text-encre-muted">
                    Résultat du vote : <b>{ouiCount} pour</b> · <b>{nonCount} contre</b>
                    {" "}({votes.length} participant{votes.length > 1 ? "s" : ""})
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
