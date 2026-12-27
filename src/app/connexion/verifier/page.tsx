import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { safeRedirectPath } from "@/lib/auth/guards";
import { normalizeEmail } from "@/lib/auth/magic-link";
import { verifyMagicLinkAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function VerifierMagicLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; token?: string; next?: string }>;
}) {
  const { email, token, next } = await searchParams;
  const cleanEmail = email ? normalizeEmail(email) : "";
  const cleanToken = token?.trim() ?? "";
  const safeNext = safeRedirectPath(next, "/decouvrir");
  const isValidParams = Boolean(cleanEmail && cleanToken.length >= 16);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-lg px-6 py-10">
        <h1 className="text-2xl font-semibold">Finaliser la connexion</h1>

        {isValidParams ? (
          <div className="card mt-6 space-y-4 p-5">
            <p className="text-sm text-encre-muted">
              Cliquez sur le bouton ci-dessous pour ouvrir votre session avec
              l&apos;adresse <b>{cleanEmail}</b>.
            </p>
            <form action={verifyMagicLinkAction}>
              <input type="hidden" name="email" value={cleanEmail} />
              <input type="hidden" name="token" value={cleanToken} />
              <input type="hidden" name="next" value={safeNext} />
              <button type="submit" className="btn btn-primary w-full">
                Confirmer et se connecter
              </button>
            </form>
            <p className="text-xs text-encre-muted">
              Cette étape protège votre lien à usage unique contre les aperçus
              automatiques des messageries.
            </p>
          </div>
        ) : (
          <div className="card mt-6 space-y-3 p-5 text-sm">
            <p className="font-medium text-red-900">Lien incomplet ou invalide</p>
            <p className="text-encre-muted">
              Ce lien de connexion ne peut pas être utilisé. Demandez un nouveau lien
              depuis la page de connexion.
            </p>
            <Link href="/connexion" className="btn inline-block">
              Retour à la connexion
            </Link>
          </div>
        )}
      </main>
    </>
  );
}
