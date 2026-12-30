import Link from "next/link";
import { createProgramAction } from "@/app/actions";
import { MainNavLinks } from "./MainNavLinks";
import { AuthStatus } from "./AuthStatus";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-trait bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-5">
          <Link
            href="/decouvrir"
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-encre sm:text-base"
          >
            <span
              aria-hidden
              className="grid h-6 w-6 place-items-center rounded bg-encre font-mono text-[11px] font-bold text-creme-50"
            >
              FD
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
              + Nouveau programme
            </button>
          </form>
          <AuthStatus />
        </div>
      </div>
    </header>
  );
}
