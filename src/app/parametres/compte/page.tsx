import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { AccountClient } from "@/components/AccountClient";
import { VerifBadge } from "@/components/ui";
import { currentUserId } from "@/lib/auth/guards";
import { getStore } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mon compte — Forgeons Demain",
  description: "Gérer votre nom d'affichage et vos droits RGPD sur Forgeons Demain.",
};

export default async function AccountSettingsPage() {
  const userId = await currentUserId();
  if (!userId) redirect("/connexion?next=/parametres/compte");

  const store = getStore();
  const [user, myPrograms] = await Promise.all([
    store.getUser(userId),
    store.listUserProgramSummaries(userId),
  ]);
  if (!user) redirect("/connexion?next=/parametres/compte");

  const ownedPrograms = myPrograms.filter((p) => p.role === "proprietaire");
  const privateProgramsCount = ownedPrograms.filter(
    (p) => p.visibility === "prive",
  ).length;
  const publicProgramsCount = ownedPrograms.filter(
    (p) => p.visibility === "public",
  ).length;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl space-y-6 px-6 py-8">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="label">Paramètres</div>
            <div className="mt-1 flex items-center gap-2">
              <h1 className="text-2xl font-semibold">Mon compte</h1>
              <VerifBadge badge={user.badge} verified={user.verified} />
            </div>
            <p className="mt-1 text-sm text-encre-muted">
              Modifiez votre nom d&apos;affichage ou exercez vos droits RGPD en
              autonomie.
            </p>
          </div>
          <Link href="/parametres/api" className="btn px-3 py-1.5 text-xs">
            Clés API →
          </Link>
        </header>

        <AccountClient
          initialName={user.name}
          email={user.email ?? ""}
          privateProgramsCount={privateProgramsCount}
          publicProgramsCount={publicProgramsCount}
        />
      </main>
    </>
  );
}
