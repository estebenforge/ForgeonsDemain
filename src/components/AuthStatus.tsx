"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Badge } from "@/types";
import { signOutAction } from "@/app/connexion/actions";
import { VerifBadge } from "./ui";

type SessionShape = { user?: { name?: string; badge?: Badge } } | null;

export function AuthStatus() {
  const [session, setSession] = useState<SessionShape>(null);
  const [loaded, setLoaded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname() || "/";

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((s) => setSession(s))
      .catch(() => setSession(null))
      .finally(() => setLoaded(true));
  }, [pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  if (!loaded) {
    return <span className="btn pointer-events-none px-2.5 py-1.5 text-xs opacity-0">…</span>;
  }

  if (session?.user?.name) {
    const isMyPrograms = pathname.startsWith("/mes-programmes");
    const isNotifs = pathname.startsWith("/notifications");
    return (
      <div className="flex items-center gap-1.5">
        <Link
          href="/mes-programmes"
          className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
            isMyPrograms
              ? "bg-encre text-creme-50"
              : "border border-trait bg-creme-50 text-encre hover:bg-creme-200/70"
          }`}
          title="Mes programmes et brouillons privés"
        >
          Mes programmes
        </Link>

        <Link
          href="/notifications"
          className={`grid h-8 w-8 place-items-center rounded-md transition-colors ${
            isNotifs
              ? "bg-encre text-creme-50"
              : "border border-trait bg-creme-50 text-encre-soft hover:bg-creme-200/70 hover:text-encre"
          }`}
          title="Notifications"
          aria-label="Notifications"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          </svg>
        </Link>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-1.5 rounded-md border border-trait bg-creme-50 px-2.5 py-1.5 text-xs font-medium text-encre hover:bg-creme-200/70"
            aria-expanded={menuOpen}
          >
            <span className="max-w-[110px] truncate">{session.user.name}</span>
            {session.user.badge && <VerifBadge badge={session.user.badge} verified />}
            <span aria-hidden className="text-[10px] text-encre-muted">
              ▾
            </span>
          </button>

          {menuOpen && (
            <div className="absolute right-0 z-50 mt-1.5 w-56 rounded-card border border-trait bg-surface p-1.5 shadow-lg">
              <Link
                href="/mes-programmes"
                onClick={() => setMenuOpen(false)}
                className="block rounded px-3 py-2 text-xs text-encre hover:bg-creme-100"
              >
                Mes programmes &amp; brouillons
              </Link>
              <Link
                href="/organisations"
                onClick={() => setMenuOpen(false)}
                className="block rounded px-3 py-2 text-xs text-encre hover:bg-creme-100"
              >
                Mes organisations
              </Link>
              <Link
                href="/parametres/compte"
                onClick={() => setMenuOpen(false)}
                className="block rounded px-3 py-2 text-xs text-encre hover:bg-creme-100"
              >
                Mon compte &amp; profil
              </Link>
              <Link
                href="/parametres/api"
                onClick={() => setMenuOpen(false)}
                className="block rounded px-3 py-2 text-xs text-encre hover:bg-creme-100"
              >
                Clés API &amp; intégrations
              </Link>
              <Link
                href="/notifications"
                onClick={() => setMenuOpen(false)}
                className="block rounded px-3 py-2 text-xs text-encre hover:bg-creme-100"
              >
                Notifications
              </Link>
              <div className="my-1 border-t border-trait" />
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="w-full rounded px-3 py-2 text-left text-xs text-conteste hover:bg-creme-100"
                >
                  Se déconnecter
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <Link href="/connexion" className="btn px-3 py-1.5 text-xs font-medium">
      Se connecter
    </Link>
  );
}
