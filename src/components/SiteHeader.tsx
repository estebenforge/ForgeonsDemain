import Link from "next/link";
import { createProgramAction } from "@/app/actions";
import { AuthStatus } from "./AuthStatus";

// En-tête du site. Reste un composant serveur SANS lecture de cookies, pour ne
// pas casser la génération statique des pages publiques : l'état de connexion est
// géré par <AuthStatus/> côté client.
export function SiteHeader() {
  return (
    <header className="border-b border-trait bg-surface/70 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span aria-hidden className="text-or">
            ⚒
          </span>
          Forgeons&nbsp;Demain
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          <Link href="/decouvrir" className="btn">
            Découvrir
          </Link>
          <form action={createProgramAction}>
            <button type="submit" className="btn">
              + Nouveau programme
            </button>
          </form>
          <AuthStatus />
        </nav>
      </div>
    </header>
  );
}
