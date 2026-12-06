import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramPagesNav } from "@/components/ProgramPagesNav";
import { getStore } from "@/lib/db";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { flattenMeasures } from "@/lib/derived";
import type { ThreadTargetType } from "@/types";
import { createThreadAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function DebatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    scope?: string;
    status?: string;
    targetType?: string;
    targetId?: string;
  }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const store = getStore();
  const { program, role, userId } = await requireProgramReadBySlug(slug);
  const isMember = role !== null;

  // Sécurité : jamais d'accès aux débats internes pour les non-membres
  const activeScope =
    sp.scope === "interne" && isMember
      ? "interne"
      : program.visibility === "prive"
        ? "interne"
        : "public";

  const targetTypeFilter =
    sp.targetType &&
    ["bloc", "chapter", "intention", "measure", "proposition"].includes(sp.targetType)
      ? (sp.targetType as ThreadTargetType)
      : undefined;

  const allThreads = await store.listThreads(program.id, {
    includeInternal: isMember,
    targetType: targetTypeFilter,
    targetId: sp.targetId,
  });

  const threads = allThreads.filter((t) => {
    if (t.scope !== activeScope) return false;
    if (sp.status === "ouvert" && t.status !== "ouvert") return false;
    if (sp.status === "resolu" && t.status !== "resolu") return false;
    return true;
  });

  const authorMap = new Map<string, string>();
  await Promise.all(
    Array.from(new Set(threads.map((t) => t.authorId))).map(async (aid) => {
      const u = await store.getUser(aid);
      if (u) authorMap.set(aid, u.name);
    }),
  );

  // Carte des cibles lisibles (Blocs & Mesures) pour le sélecteur et les badges
  const targetLabels = new Map<string, string>();
  for (const b of program.blocs) {
    targetLabels.set(`bloc:${b.id}`, `Bloc · ${b.title}`);
  }
  const flatMeasures = flattenMeasures(program);
  for (const mc of flatMeasures) {
    targetLabels.set(`measure:${mc.measure.id}`, `Mesure · ${mc.measure.title}`);
  }

  const internalCount = allThreads.filter((t) => t.scope === "interne").length;
  const publicCount = allThreads.filter((t) => t.scope === "public").length;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="label">
          <Link href={`/programme/${slug}`} className="hover:underline">
            {program.title}
          </Link>{" "}
          / débats & forum
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">Forum & Débats</h1>
          <ProgramPagesNav slug={slug} active="debats" />
        </div>

        {/* Sélecteur Atelier interne vs Débats publics */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {program.visibility === "public" && (
              <Link
                href={`/programme/${slug}/debats?scope=public`}
                className={`pill ${activeScope === "public" ? "pill-active" : ""}`}
              >
                Débats publics ({publicCount})
              </Link>
            )}
            {isMember && (
              <Link
                href={`/programme/${slug}/debats?scope=interne`}
                className={`pill ${activeScope === "interne" ? "pill-active" : ""}`}
              >
                Atelier interne ({internalCount})
              </Link>
            )}
            <span className="mx-1 text-trait">|</span>
            <Link
              href={`/programme/${slug}/debats?scope=${activeScope}`}
              className={`text-xs ${!sp.status ? "font-semibold underline" : "text-encre-muted hover:underline"}`}
            >
              Tous
            </Link>
            <Link
              href={`/programme/${slug}/debats?scope=${activeScope}&status=ouvert`}
              className={`text-xs ${sp.status === "ouvert" ? "font-semibold underline" : "text-encre-muted hover:underline"}`}
            >
              Ouverts
            </Link>
            <Link
              href={`/programme/${slug}/debats?scope=${activeScope}&status=resolu`}
              className={`text-xs ${sp.status === "resolu" ? "font-semibold underline" : "text-encre-muted hover:underline"}`}
            >
              Résolus
            </Link>
          </div>
          {sp.targetId && (
            <Link
              href={`/programme/${slug}/debats?scope=${activeScope}`}
              className="text-xs text-verifie hover:underline"
            >
              ✕ Effacer le filtre sur ce nœud
            </Link>
          )}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
          {/* Liste des fils */}
          <section className="space-y-3">
            {threads.length === 0 ? (
              <div className="card p-6 text-sm text-encre-muted">
                Aucun débat dans cet espace pour l&apos;instant. Lancez une discussion à droite — un débat mûr pourra ensuite être converti en proposition en 1 clic.
              </div>
            ) : (
              threads.map((t) => {
                const targetTag =
                  t.targetType && t.targetId
                    ? targetLabels.get(`${t.targetType}:${t.targetId}`) ??
                      `${t.targetType}`
                    : "Forum général";
                return (
                  <Link
                    key={t.id}
                    href={`/programme/${slug}/debats/${t.id}`}
                    className="card block p-4 transition hover:border-encre-muted"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {t.pinned && (
                          <span className="rounded-full border border-or-border bg-or-bg px-2 py-0.5 text-[11px] text-or">
                            Épinglé
                          </span>
                        )}
                        <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[11px] text-encre-muted">
                          {targetTag}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] ${
                            t.status === "resolu"
                              ? "border-verifie/40 bg-verifie/10 text-verifie"
                              : t.status === "verrouille"
                                ? "border-trait bg-creme-200 text-encre-muted"
                                : "border-trait bg-surface text-encre-soft"
                          }`}
                        >
                          {t.status === "resolu"
                            ? "Résolu"
                            : t.status === "verrouille"
                              ? "Verrouillé"
                              : "Ouvert"}
                        </span>
                        {t.convertedPropositionId && (
                          <span className="rounded-full border border-verifie/40 bg-verifie/10 px-2 py-0.5 text-[11px] text-verifie">
                            → Converti en proposition
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-encre-muted">
                        💬 {t.commentCount ?? 0}
                      </span>
                    </div>
                    <h2 className="mt-2 font-semibold">{t.title}</h2>
                    <p className="mt-1 line-clamp-2 text-sm text-encre-soft">
                      {t.body}
                    </p>
                    <div className="mt-2 text-xs text-encre-muted">
                      Par <b>{authorMap.get(t.authorId) ?? "Membre"}</b> ·{" "}
                      {new Date(t.updatedAt).toLocaleDateString("fr-FR")}
                    </div>
                  </Link>
                );
              })
            )}
          </section>

          {/* Formulaire nouveau débat */}
          <aside className="card h-fit p-5">
            <div className="label mb-3">Ouvrir un débat</div>
            {!userId ? (
              <div className="space-y-2 text-sm text-encre-muted">
                <p>Connectez-vous pour participer au forum et ouvrir des discussions.</p>
                <Link
                  href={`/connexion?next=${encodeURIComponent(`/programme/${slug}/debats`)}`}
                  className="btn btn-primary block w-full text-center text-sm"
                >
                  Se connecter
                </Link>
              </div>
            ) : (
              <form action={createThreadAction} className="space-y-3">
                <input type="hidden" name="programId" value={program.id} />
                <input type="hidden" name="scope" value={activeScope} />
                {targetTypeFilter && sp.targetId ? (
                  <>
                    <input type="hidden" name="targetType" value={targetTypeFilter} />
                    <input type="hidden" name="targetId" value={sp.targetId} />
                    <div className="rounded-lg border border-trait bg-creme-100 px-3 py-2 text-xs text-encre-soft">
                      Sujet lié à :{" "}
                      <b>
                        {targetLabels.get(`${targetTypeFilter}:${sp.targetId}`) ??
                          sp.targetId}
                      </b>
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="label mb-1 block text-[10px]" htmlFor="th-bloc">
                      Rattacher à un Bloc (optionnel)
                    </label>
                    <select
                      id="th-bloc"
                      name="targetId"
                      className="field text-xs"
                      defaultValue=""
                    >
                      <option value="">Forum général du programme</option>
                      {program.blocs.map((b) => (
                        <option key={b.id} value={b.id}>
                          Bloc · {b.title}
                        </option>
                      ))}
                    </select>
                    <input type="hidden" name="targetType" value="bloc" />
                  </div>
                )}

                <div>
                  <label className="label mb-1 block text-[10px]" htmlFor="th-title">
                    Sujet du débat *
                  </label>
                  <input
                    id="th-title"
                    name="title"
                    required
                    minLength={3}
                    maxLength={200}
                    className="field text-sm"
                    placeholder="Ex. Comment financer la gratuité des cantines ?"
                  />
                </div>
                <div>
                  <label className="label mb-1 block text-[10px]" htmlFor="th-body">
                    Contexte, arguments, sources *
                  </label>
                  <textarea
                    id="th-body"
                    name="body"
                    required
                    minLength={3}
                    rows={4}
                    className="field text-sm"
                    placeholder="Exposez le point à débattre, les options envisagées…"
                  />
                </div>
                <button type="submit" className="btn btn-primary w-full text-sm">
                  Publier dans {activeScope === "interne" ? "l'atelier interne" : "le forum public"}
                </button>
              </form>
            )}
          </aside>
        </div>
      </main>
    </>
  );
}
