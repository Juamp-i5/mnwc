/** Lugares que cuentan como logro: el podio. */
export const PODIUM = 3;

export function describePlacement(place: number): string {
  return place === 1 ? "Campeón" : `${place}.º lugar`;
}

/** Mejor lugar primero; entre iguales, el torneo más reciente. */
export function sortAchievements<T extends { place: number; startsAt: string }>(
  items: T[],
): T[] {
  return items.toSorted(
    (a, b) => a.place - b.place || b.startsAt.localeCompare(a.startsAt),
  );
}
