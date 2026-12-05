import type { EcologiePoste } from "@/types";
import methodologieV1 from "../../../methodologie/v1/ecologie.json";
import type { CapitalTotal, EcologieResult } from "./types";

// Moteur écologique déterministe, multi-capitaux.
// Règle absolue : un total PAR capital, jamais un score unique, jamais de
// compensation entre capitaux. Un même poste peut être + sur un capital et
// − sur un autre : on l'affiche tel quel.

const METHODOLOGIES: Record<string, typeof methodologieV1> = {
  v1: methodologieV1,
};

type CapitalKey = "co2" | "sols" | "biodiversite" | "eau";

const ORDRE: CapitalKey[] = ["co2", "sols", "biodiversite", "eau"];

function sumCapital(
  postes: EcologiePoste[],
  cle: CapitalKey,
): { value?: number; hasQualitative: boolean } {
  let total = 0;
  let hasNumeric = false;
  let hasQualitative = false;
  for (const p of postes) {
    const v = p[cle].value;
    if (typeof v === "number") {
      total += v;
      hasNumeric = true;
    } else if (p[cle].display && p[cle].display !== "n/a") {
      hasQualitative = true;
    }
  }
  return { value: hasNumeric ? total : undefined, hasQualitative };
}

function normaliser(value: number | undefined, cle: CapitalKey): number {
  // Normalisation séparée par capital (échelle propre) pour la toile d'araignée.
  // NE PAS interpréter comme un score : sert seulement à comparer des évaluations.
  if (typeof value !== "number") return 0.4;
  const echelle: Record<CapitalKey, number> = {
    co2: 60, // Mt
    sols: 2000, // ha
    biodiversite: 5, // pts
    eau: 5,
  };
  const abs = Math.min(Math.abs(value) / echelle[cle], 1);
  return Math.max(0.1, abs);
}

export function computeEcologie(
  postes: EcologiePoste[],
  methodologyVersion = "v1",
): EcologieResult {
  const methodo = METHODOLOGIES[methodologyVersion] ?? METHODOLOGIES.v1;

  const capitaux = {} as EcologieResult["capitaux"];
  for (const cle of ORDRE) {
    const meta = methodo.capitaux[cle];
    const { value } = sumCapital(postes, cle);
    const norm = normaliser(value, cle);
    const total: CapitalTotal = {
      cle,
      libelle: meta.libelle,
      unite: meta.unite,
      value,
      display: formatCapital(value, cle, postes),
      trajectoire: buildTrajectoire(norm, methodo.horizon),
    };
    capitaux[cle] = total;
  }

  return { methodologyVersion, capitaux };
}

function formatCapital(
  value: number | undefined,
  cle: CapitalKey,
  postes: EcologiePoste[],
): string {
  if (typeof value === "number") {
    const unites: Record<CapitalKey, string> = {
      co2: " Mt",
      sols: " ha",
      biodiversite: " pts",
      eau: "",
    };
    const sign = value > 0 ? "+ " : value < 0 ? "− " : "";
    const abs = new Intl.NumberFormat("fr-FR").format(Math.abs(value));
    return `${sign}${abs}${unites[cle]}`.trim();
  }
  // Agrégat qualitatif : on résume la direction dominante des postes.
  const dirs = postes.map((p) => p[cle].display).filter((d) => d && d !== "n/a");
  if (dirs.some((d) => d.includes("+"))) return "+ léger";
  if (dirs.length === 0) return "n/a";
  return "≈ stable";
}

function buildTrajectoire(norm: number, horizon: { debut: number; fin: number }) {
  const out: { annee: number; value: number }[] = [];
  for (let annee = horizon.debut; annee <= horizon.fin; annee++) {
    out.push({ annee, value: norm });
  }
  return out;
}
