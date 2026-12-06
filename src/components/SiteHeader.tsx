import Link from "next/link";
import { createProgramAction } from "@/app/actions";
import { AuthStatus } from "./AuthStatus";

export function SiteHeader() {
  return (
    <header className="border-b border-trait bg-surface/70 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-6 py-3">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span aria-hidden className="text-or">
            ⚒
          </span>
          Forgeons&nbsp;Demain
        </Link>
        <nav className="flex flex-wrap items-center gap-2 text-sm">
          <Link href="/decouvrir" className="btn">
            Découvrir
          </Link>
          <Link href="/organisations" className="btn">
            Organisations
          </Link>
          <Link href="/notifications" className="btn" title="Notifications">
            🔔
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
