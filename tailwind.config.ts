import type { Config } from "tailwindcss";

// Palette « forge » reprise à l'identique des wireframes (basse fidélité, chaude).
// Fond crème, encre presque noire pour les pastilles actives, or/ambre pour la
// mesure clé ★ et les étoiles, bleu pour les badges « vérifié », rouge pour
// « conteste ». Chaque capital écologique a sa couleur de repère — jamais fusionnée.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        page: "#e7e5e0",
        surface: "#ffffff",
        creme: {
          50: "#faf8f4",
          100: "#f6f4f0",
          200: "#f4f1ec",
          300: "#eeebe6",
          400: "#e9e6e0",
        },
        encre: {
          DEFAULT: "#1d1c1a",
          soft: "#3d3b37",
          muted: "#6a6864",
          faint: "#9b9995",
          ghost: "#c4c1bb",
        },
        trait: {
          DEFAULT: "#d7d4ce",
          soft: "#e6e3dd",
        },
        // Or — mesure clé ★, étoiles, « officiel ».
        or: {
          DEFAULT: "#9a7b2e",
          bg: "#f2ead6",
          border: "#e0d2ab",
        },
        // Bleu — badges « vérifié », attestations « atteste ».
        verifie: {
          DEFAULT: "#3d6685",
          bg: "#e4edf3",
          border: "#cfe0eb",
        },
        // Rouge — attestations « conteste ».
        conteste: {
          DEFAULT: "#93463c",
          bg: "#f3e6e3",
          border: "#e6cec9",
        },
        // Capitaux écologiques (couleurs de repère, non substituables).
        capital: {
          co2: "#5b6b4f",
          sols: "#a8724b",
          biodiv: "#4f7a5b",
          eau: "#3d6685",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      letterSpacing: {
        label: "0.08em",
      },
      borderRadius: {
        card: "14px",
      },
    },
  },
  plugins: [],
};

export default config;
