import { STARTERS } from "@/lib/tournaments/registration";

type Member = { type: string; accountServers: string[] };

/**
 * Por cada servidor del equipo, cuántos titulares y suplentes tienen cuenta de
 * Riot ahí, y si alcanza para inscribirse. La inscripción vuelve a revisar
 * rango y demás requisitos de cada torneo.
 */
export function accountCoverage(members: Member[], servers: string[]) {
  return servers.map((server) => {
    const count = (type: string) =>
      members.filter((m) => m.type === type && m.accountServers.includes(server))
        .length;
    const starters = count("titular");
    return {
      server,
      starters,
      substitutes: count("suplente"),
      isReady: starters >= STARTERS,
    };
  });
}
