import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import { getStore } from "@/lib/db";
import { canModerateThreads, requireProgramReadBySlug } from "@/lib/auth/guards";
import {
  createCommentAction,
  moderateCommentAction,
  togglePinThreadAction,
  updateThreadStatusAction,
} from "../actions";

export const dynamic = "force-dynamic";

export default async function ThreadDetailPage({
  params,
}: {
  params: Promise<{ slug: string; threadId: string }>;
}) {
  const { slug, threadId } = await params;
  const store = getStore();
  const { program, role, userId } = await requireProgramReadBySlug(slug);

  const thread = await store.getThread(threadId);
  if (!thread || thread.programId !== program.id) notFound();
  // Confidentialité stricte : un débat interne renvoie 404 aux non-membres
  if (thread.scope === "interne" && !role) notFound();

  const comments = await store.listComments(thread.id);
  const authorIds = Array.from(
    new Set([thread.authorId, ...comments.map((c) => c.authorId)]),
  );
  const users = new Map<string, string>();
  await Promise.all(
    authorIds.map(async (aid) => {
      const u = await store.getUser(aid);
      if (u) users.set(aid, u.name);
    }),
  );

  const canMod = canModerateThreads(role);
  const isAuthor = userId === thread.authorId;

  const convertHref = `/programme/${slug}/proposer?fromThreadId=${encodeURIComponent(thread.id)}${
    thread.targetType === "measure" && thread.targetId
      ? `&kind=modifier-mesure&measureId=${encodeURIComponent(thread.targetId)}`
      : ""
  }`;

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="debats"
        role={role}
        subCrumb={{
          backHref: `/programme/${slug}/debats?scope=${thread.scope}`,
          backLabel: "Débats",
          label: thread.title.slice(0, 48),
        }}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-4">
          <Link
            href={`/programme/${slug}/debats?scope=${thread.scope}`}
            className="text-xs text-encre-muted hover:text-encre hover:underline"
          >
            ← Retour aux débats
          </Link>
        </div>

        {/* En-tête du fil */}
        <article className="card max-w-4xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {thread.pinned && (
                <span className="rounded-full border border-or-border bg-or-bg px-2.5 py-0.5 text-or">
                  Épinglé
                </span>
              )}
              <span className="rounded-full border border-trait bg-creme-100 px-2.5 py-0.5 text-encre-muted">
                {thread.scope === "interne" ? "Atelier interne" : "Public"}
              </span>
              <span className="rounded-full border border-trait px-2.5 py-0.5">
                {thread.status === "resolu"
                  ? "Résolu"
                  : thread.status === "verrouille"
                    ? "Verrouillé"
                    : "Ouvert"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {thread.convertedPropositionId ? (
                <Link
                  href={`/programme/${slug}/propositions/${thread.convertedPropositionId}`}
                  className="btn border-verifie/40 bg-verifie/10 px-3 py-1 text-xs text-verifie"
                >
                  Voir la proposition liée →
                </Link>
              ) : (
                userId &&
                thread.status !== "verrouille" && (
                  <Link href={convertHref} className="btn btn-primary px-3 py-1 text-xs">
                    Convertir en proposition →
                  </Link>
                )
              )}
            </div>
          </div>

          <h1 className="mt-3 text-xl font-semibold">{thread.title}</h1>
          <div className="mt-1 text-xs text-encre-muted">
            Ouvert par <b>{users.get(thread.authorId) ?? "Membre"}</b> le{" "}
            {new Date(thread.createdAt).toLocaleDateString("fr-FR")}
          </div>
          <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-encre-soft">
            {thread.body}
          </div>

          {/* Contrôles de modération / résolution */}
          {(canMod || isAuthor) && (
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-trait pt-4">
              {thread.status !== "resolu" ? (
                <form action={updateThreadStatusAction}>
                  <input type="hidden" name="threadId" value={thread.id} />
                  <input type="hidden" name="status" value="resolu" />
                  <button className="btn px-3 py-1 text-xs">✓ Marquer résolu</button>
                </form>
              ) : (
                <form action={updateThreadStatusAction}>
                  <input type="hidden" name="threadId" value={thread.id} />
                  <input type="hidden" name="status" value="ouvert" />
                  <button className="btn px-3 py-1 text-xs">Rouvrir</button>
                </form>
              )}
              {canMod && (
                <>
                  <form action={togglePinThreadAction}>
                    <input type="hidden" name="threadId" value={thread.id} />
                    <input type="hidden" name="pinned" value={String(!thread.pinned)} />
                    <button className="btn px-3 py-1 text-xs">
                      {thread.pinned ? "Désépingler" : "Épingler"}
                    </button>
                  </form>
                  <form action={updateThreadStatusAction}>
                    <input type="hidden" name="threadId" value={thread.id} />
                    <input
                      type="hidden"
                      name="status"
                      value={thread.status === "verrouille" ? "ouvert" : "verrouille"}
                    />
                    <button className="btn px-3 py-1 text-xs text-conteste">
                      {thread.status === "verrouille" ? "Déverrouiller" : "Verrouiller"}
                    </button>
                  </form>
                </>
              )}
            </div>
          )}
        </article>

        {/* Réponses */}
        <section className="mt-6 max-w-4xl space-y-3">
          <div className="label">Réponses ({comments.length})</div>
          {comments.map((c) => (
            <div key={c.id} className="card p-4">
              <div className="flex items-center justify-between gap-2 text-xs text-encre-muted">
                <span>
                  <b className="text-encre">{users.get(c.authorId) ?? "Membre"}</b> ·{" "}
                  {new Date(c.createdAt).toLocaleString("fr-FR")}
                </span>
                {canMod && (
                  <form action={moderateCommentAction}>
                    <input type="hidden" name="threadId" value={thread.id} />
                    <input type="hidden" name="commentId" value={c.id} />
                    <input
                      type="hidden"
                      name="isModerated"
                      value={String(!c.isModerated)}
                    />
                    <button className="text-xs text-encre-ghost hover:text-conteste">
                      {c.isModerated ? "Restaurer" : "Masquer"}
                    </button>
                  </form>
                )}
              </div>
              {c.isModerated ? (
                <p className="mt-2 italic text-xs text-encre-muted">
                  Commentaire masqué par la modération.
                </p>
              ) : (
                <p className="mt-2 whitespace-pre-wrap text-sm text-encre-soft">
                  {c.body}
                </p>
              )}
            </div>
          ))}

          {/* Formulaire de réponse */}
          {thread.status === "verrouille" ? (
            <div className="card p-4 text-xs text-encre-muted">
              Ce débat est verrouillé et n&apos;accepte plus de nouvelles réponses.
            </div>
          ) : !userId ? (
            <div className="card p-4 text-sm text-encre-muted">
              <Link
                href={`/connexion?next=${encodeURIComponent(`/programme/${slug}/debats/${thread.id}`)}`}
                className="text-verifie underline"
              >
                Connectez-vous
              </Link>{" "}
              pour répondre à ce débat.
            </div>
          ) : (
            <form action={createCommentAction} className="card p-4 space-y-3">
              <input type="hidden" name="threadId" value={thread.id} />
              <label className="label block text-[10px]" htmlFor="reply-body">
                Votre contribution
              </label>
              <textarea
                id="reply-body"
                name="body"
                required
                rows={3}
                className="field text-sm"
                placeholder="Ajoutez un argument, une source ou une nuance…"
              />
              <button type="submit" className="btn btn-primary text-sm">
                Répondre
              </button>
            </form>
          )}
        </section>
      </main>
    </>
  );
}
