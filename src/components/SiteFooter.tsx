import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-trait bg-surface/60 print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-encre-muted">
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className="grid h-5 w-5 place-items-center rounded bg-encre font-mono text-[9px] font-bold text-creme-50"
          >
            FD
          </span>
          <span>Forgeons Demain — Plateforme open source de programmes politiques</span>
        </div>
        <nav aria-label="Liens légaux" className="flex flex-wrap items-center gap-4">
          <Link href="/mentions-legales" className="hover:text-encre hover:underline">
            Mentions légales
          </Link>
          <Link href="/confidentialite" className="hover:text-encre hover:underline">
            Confidentialité (RGPD)
          </Link>
          <Link href="/cgu" className="hover:text-encre hover:underline">
            CGU &amp; Charte
          </Link>
        </nav>
      </div>
    </footer>
  );
}
