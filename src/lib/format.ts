// Formatage FR. L'UI est en français (voir CLAUDE.md).

const nf1 = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});
const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Montant en Md€ avec signe explicite (« − 4,2 Md », « + 1,1 Md »). */
export function formatMd(n: number): string {
  const sign = n > 0 ? "+ " : n < 0 ? "− " : "";
  return `${sign}${nf1.format(Math.abs(n))} Md`;
}

/** Entier localisé (« 1 284 »). */
export function formatInt(n: number): string {
  return nf0.format(n);
}
