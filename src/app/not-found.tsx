import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFoundPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-6 text-center">
        <div className="label">404 · Introuvable</div>
        <h1 className="mt-2 text-2xl font-semibold">Page ou programme introuvable</h1>
        <p className="mt-2 text-sm text-encre-muted">
          Cette ressource n&apos;existe pas, a été supprimée, ou est un brouillon privé réservé à
          ses membres.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/decouvrir" className="btn btn-primary">
            Explorer les programmes publics
          </Link>
          <Link href="/connexion" className="btn">
            Se connecter
          </Link>
        </div>
      </main>
    </>
  );
}
