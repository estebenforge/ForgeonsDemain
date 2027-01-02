import type { SVGProps } from "react";

interface ForgeonsLogoProps extends SVGProps<SVGSVGElement> {
  /** "dark" = pastille encre avec enclume crème (défaut sur fond clair) ; "light" = inversé */
  variant?: "dark" | "light";
}

/**
 * Emblème « Enclume & Étincelle » de Forgeons Demain.
 * Palette forge : encre (#1d1c1a), crème (#faf8f4), étincelle or (#cfa844 / #9a7b2e).
 */
export function ForgeonsLogo({
  variant = "dark",
  className = "h-7 w-7 shrink-0",
  ...props
}: ForgeonsLogoProps) {
  const badgeBg = variant === "dark" ? "#1d1c1a" : "#faf8f4";
  const anvilFill = variant === "dark" ? "#faf8f4" : "#1d1c1a";
  const sparkFill = variant === "dark" ? "#cfa844" : "#9a7b2e";

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="2" y="2" width="44" height="44" rx="11" fill={badgeBg} />
      <path
        d="M25 8.5L26.6 12.9L31 14.5L26.6 16.1L25 20.5L23.4 16.1L19 14.5L23.4 12.9Z"
        fill={sparkFill}
      />
      <path
        d="M9 23.5H38.4C38.7 23.5 39 23.8 39 24.1V26.6C39 28.1 37.8 29 36 29H31L34.5 37.5H15.5L19 29H16.6C12.6 29 10 26.8 9 23.5Z"
        fill={anvilFill}
      />
    </svg>
  );
}

/**
 * Icône pioche pour « piocher » (forker) un bloc, chapitre, intention ou mesure
 * dans son propre programme.
 */
export function PickaxeIcon({
  className = "h-4 w-4 shrink-0",
  ...props
}: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M4.5 19.5L17 7"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M7 5Q18.2 5.8 19 17Q13.4 10.6 7 5Z"
        fill="currentColor"
      />
    </svg>
  );
}
