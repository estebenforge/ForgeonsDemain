import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { ApiKeysClient } from "@/components/ApiKeysClient";
import { currentUserId } from "@/lib/auth/guards";
import { getStore } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Clés API & Intégrations IA — Forgeons Demain",
  description: "Gérez vos clés API personnelles pour connecter des agents IA ou scripts.",
};

export default async function ApiSettingsPage() {
  const userId = await currentUserId();
  if (!userId) {
    redirect("/connexion?next=/parametres/api");
  }

  const tokens = await getStore().listApiTokens(userId);
  const renderedAtIso = new Date().toISOString();
  const apiBaseUrl = (
    process.env.APP_URL ||
    process.env.AUTH_URL ||
    "https://forgeonsdemain.inter-sign.com"
  ).replace(/\/+$/, "");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="label">Paramètres / API REST v1</div>
            <h1 className="mt-1 text-2xl font-semibold">
              Clés API &amp; Rédaction assistée par IA
            </h1>
            <p className="mt-1 text-sm text-encre-muted">
              Connectez votre agent IA ou vos outils internes via l&apos;API REST{" "}
              <code className="rounded bg-creme-200 px-1.5 py-0.5 text-xs">/api/v1</code>.
            </p>
          </div>
          <Link
            href="/api/v1"
            target="_blank"
            className="btn text-xs"
          >
            Voir le catalogue JSON /api/v1 ↗
          </Link>
        </header>

        <ApiKeysClient
          initialTokens={tokens}
          apiBaseUrl={apiBaseUrl}
          renderedAtIso={renderedAtIso}
        />

        <section className="card space-y-3 p-5 text-xs text-encre-muted">
          <div className="label">Endpoints disponibles (Bearer token)</div>
          <ul className="space-y-1.5 font-mono text-[11px] text-encre-soft">
            <li>GET /api/v1 — Catalogue complet des routes</li>
            <li>GET /api/v1/me — Profil, organisations et programmes accessibles</li>
            <li>GET / POST /api/v1/programs — Lister ou créer un programme (brouillon privé)</li>
            <li>GET / PATCH / DELETE /api/v1/programs/:id — Arbre complet, Double Chiffrage v2, édition ou suppression</li>
            <li>POST /api/v1/programs/:id/blocs · PATCH / DELETE .../blocs/:blocId</li>
            <li>POST /api/v1/programs/:id/blocs/:blocId/chapters · PATCH / DELETE .../chapters/:chapterId</li>
            <li>POST /api/v1/programs/:id/chapters/:chapterId/intentions · PATCH / DELETE .../intentions/:intentionId</li>
            <li>POST /api/v1/programs/:id/intentions/:intentionId/measures · PATCH / DELETE .../measures/:measureId</li>
            <li>GET / POST /api/v1/programs/:id/propositions — Propositions d&apos;amendement</li>
            <li>GET / POST /api/v1/programs/:id/debats — Fils de débat</li>
            <li>GET / POST /api/v1/programs/:id/versions — Enregistrer une version figée</li>
          </ul>
        </section>
      </main>
    </>
  );
}
