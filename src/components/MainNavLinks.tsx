"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/decouvrir", label: "Découvrir" },
  { href: "/comparer", label: "Comparer" },
  { href: "/organisations", label: "Organisations" },
];

export function MainNavLinks() {
  const pathname = usePathname() || "/";

  return (
    <nav
      aria-label="Navigation principale"
      className="flex flex-wrap items-center gap-1 text-sm"
    >
      {NAV_ITEMS.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
              active
                ? "bg-encre text-creme-50"
                : "text-encre-soft hover:bg-creme-200/70 hover:text-encre"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
