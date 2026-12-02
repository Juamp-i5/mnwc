const money = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "USD",
  currencyDisplay: "code",
});
const number = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

/** Centavos a "USD 10.00". */
export function formatMoney(cents: number): string {
  return money.format(cents / 100);
}

export type PrizePool =
  | { type: "fija"; amount: number }
  | { type: "variable"; share: number };

/** De centavos o puntos base a lo que usa un campo numérico. */
export function formatHundredths(value: number): string {
  return (value / 100).toFixed(2);
}

export function formatPercent(basisPoints: number): string {
  return `${number.format(basisPoints / 100)} %`;
}

export function formatEntryFee(cents: number): string {
  return cents === 0 ? "Gratis" : `${money.format(cents / 100)} por equipo`;
}

export function formatPrizePool(pool: PrizePool): string {
  if (pool.type === "variable") {
    return `${formatPercent(pool.share)} de las inscripciones`;
  }
  return pool.amount === 0 ? "Sin bolsa" : money.format(pool.amount / 100);
}

export function hasPrizePool(pool: PrizePool): boolean {
  return pool.type === "variable" || pool.amount > 0;
}

export type Rank = { liga: string; division: string | null };

export function rankName({ liga, division }: Rank): string {
  return division ? `${liga} ${division}` : liga;
}

export type RankRangePart = { text: string } | { rank: string };

/** «De Oro IV a Oro I», en partes: los rangos aparte para poder ponerles su logo. */
export function rankRangeParts(min: string | null, max: string | null): RankRangePart[] {
  if (min && max) {
    return min === max
      ? [{ text: "Solo " }, { rank: min }]
      : [{ text: "De " }, { rank: min }, { text: " a " }, { rank: max }];
  }
  if (min) return [{ rank: min }, { text: " o más" }];
  return max ? [{ text: "Hasta " }, { rank: max }] : [{ text: "Sin límite" }];
}

export function formatRankRange(min: string | null, max: string | null): string {
  return rankRangeParts(min, max)
    .map((part) => ("rank" in part ? part.rank : part.text))
    .join("");
}
