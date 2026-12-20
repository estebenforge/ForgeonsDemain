import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import { currentUserId } from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/permissions";
import { acceptInvitationAction } from "./actions";

export const dynamic = "force-dynamic";

function isExpiredIso(iso: string): boolean {
  return new Date(iso).getTime() < new Date().getTime();
}

export default async function RejoindrePage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { code } = await params;
  const { error } = await searchParams;
  const store = getStore();
  const link = await store.getInvitationLinkByCode(code);
  const userId = await currentUserId();

  const invalidReason = !link || !link.programId
    ? "Ce lien d'invitation n'existe pas."
    : link.revokedAt
      ? "Ce lien d'invitation a été révoqué par l'équipe."
      : isExpiredIso(link.expiresAt)
        ? "Ce lien d'invitation a expiré."
        : link.maxUses !== null && link.maxUses !== undefined && link.useCount >= link.maxUses
          ? "Ce lien a atteint son nombre maximal d'utilisations."
          : null;

  const program =
    !invalidReason && link?.programId
      ? await store.getProgramById(link.programId)
      : null;

  const scopedBlocTitles =
    program && link && link.scopedBlocIds.length > 0
      ? program.blocs
          .filter((b) => link.scopedBlocIds.includes(b.id))
          .map((b) => b.title)
      : [];

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-lg px-6 py-12">
        <div className="card p-6">
          <div className="label">Invitation d&apos;équipe</div>
          {invalidReason || !program || !link ? (
            <>
              <h1 className="mt-1 text-xl font-semibold">Invitation indisponible</h1>
              <p className="mt-2 text-sm text-encre-muted">
                {invalidReason ?? "Programme introuvable."}
              </p>
              <Link href="/decouvrir" className="btn mt-5 inline-block">
                Retour à la découverte
              </Link>
            </>
          ) : (
            <>
              <h1 className="mt-1 text-xl font-semibold">
                Rejoindre « {program.title} »
              </h1>
              <p className="mt-2 text-sm text-encre-soft">
                Vous êtes invité(e) en tant que{" "}
                <b>{ROLE_LABELS[link.programRole ?? "contributeur"]}</b>.
              </p>
              {scopedBlocTitles.length > 0 && (
                <div className="mt-3 rounded-lg border border-trait bg-creme-100 p-3 text-xs text-encre-soft">
                  <b>Commission(s) assignée(s) :</b> {scopedBlocTitles.join(", ")}
                </div>
              )}
              {error && (
                <div className="mt-3 rounded-lg border border-conteste/30 bg-conteste/5 px-3 py-2 text-xs text-conteste">
                  {error}
                </div>
              )}

              {userId ? (
                <form action={acceptInvitationAction} className="mt-5">
                  <input type="hidden" name="code" value={code} />
                  <button type="submit" className="btn btn-primary w-full">
                    Accepter et rejoindre le programme
                  </button>
                </form>
              ) : (
                <div className="mt-5 space-y-2">
                  <p className="text-xs text-encre-muted">
                    Connectez-vous d&apos;abord pour accepter cette invitation.
                  </p>
                  <Link
                    href={`/connexion?next=${encodeURIComponent(`/rejoindre/${code}`)}`}
                    className="btn btn-primary block w-full text-center"
                  >
                    Se connecter pour rejoindre
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </>
  );
}
