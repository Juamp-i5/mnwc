/**
 * El rango de un titular para una scrim: el de su cuenta en ese servidor o,
 * si no tiene, el mejor de sus cuentas. Los ids de rangos van de menor a mayor.
 */
export function playerRankId(
  accounts: { server: string; rankId: number | null }[],
  server?: string | null,
): number | null {
  const there = accounts.find((account) => account.server === server);
  if (there?.rankId) return there.rankId;
  const ranked = accounts.flatMap(({ rankId }) => (rankId ? [rankId] : []));
  return ranked.length > 0 ? Math.max(...ranked) : null;
}

/** El rango promedio, redondeado; los que no tienen rango no cuentan. */
export function averageRankId(rankIds: (number | null)[]): number | null {
  const ranked = rankIds.filter((id): id is number => id !== null);
  if (ranked.length === 0) return null;
  return Math.round(ranked.reduce((sum, id) => sum + id, 0) / ranked.length);
}
