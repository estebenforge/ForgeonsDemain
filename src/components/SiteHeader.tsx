import Link from "next/link";
import { createProgramAction } from "@/app/actions";
import { MainNavLinks } from "./MainNavLinks";
import { AuthStatus } from "./AuthStatus";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-trait bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-4">
          <Link
            href="/decouvrir"
            className="flex items-center gap-2 text-base font-semibold tracking-tight text-encre"
          >
            <span aria-hidden className="text-or">
              ⚒
            </span>
            <span>Forgeons&nbsp;Demain</span>
          </Link>
          <MainNavLinks />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <form action={createProgramAction}>
            <button
              type="submit"
              className="btn btn-primary px-3 py-1.5 text-xs font-medium"
            >
              + Nouveau
            </button>
          </form>
          <AuthStatus />
        </div>
      </div>
    </header>
  );
}
