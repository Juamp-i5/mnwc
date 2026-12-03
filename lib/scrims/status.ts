// Aparte de schemas.ts para que el navegador no cargue Zod.

/** Los de scrims_formato_ck: mejor de 1 a 7, o de 2 a 7 partidas. */
export const SCRIM_FORMATS = {
  BO1: "Mejor de 1",
  BO3: "Mejor de 3",
  BO5: "Mejor de 5",
  BO7: "Mejor de 7",
  P2: "2 partidas",
  P3: "3 partidas",
  P4: "4 partidas",
  P5: "5 partidas",
  P6: "6 partidas",
  P7: "7 partidas",
} as const;

export type ScrimFormat = keyof typeof SCRIM_FORMATS;

const STATES = {
  disponible: "Disponible",
  tomada: "Tomada",
  confirmada: "Confirmada",
  jugada: "Jugada",
  cancelada: "Cancelada",
} as const;

export type ScrimState = keyof typeof STATES;

type Scrim = {
  state: ScrimState;
  startsAt: string;
  hostId: number;
  rivalId: number | null;
};

/**
 * Qué ve y qué puede hacer quien administra los equipos `captained`. Acepta
 * cualquier equipo, juegue o no en el servidor: se ponen de acuerdo. La base
 * vuelve a comprobarlo todo; esto solo decide qué botones mostrar.
 */
export function scrimView(
  { state, startsAt, hostId, rivalId }: Scrim,
  captained: number[],
  now: Date,
) {
  const role: "anfitrion" | "rival" | null = captained.includes(hostId)
    ? "anfitrion"
    : rivalId !== null && captained.includes(rivalId)
      ? "rival"
      : null;
  const isUpcoming = Date.parse(startsAt) > now.getTime();
  const isPending = state === "disponible" || state === "tomada";

  let label: string = STATES[state];
  if (isPending && !isUpcoming) label = "Ya empezó";
  else if (state === "tomada" && role === "anfitrion") label = "Te toca confirmar";
  else if (state === "tomada" && role === "rival") label = "Esperando al anfitrión";

  return {
    role,
    label,
    acceptTeamIds:
      state === "disponible" && isUpcoming
        ? captained.filter((id) => id !== hostId)
        : [],
    canRespond: state === "tomada" && role === "anfitrion" && isUpcoming,
    // Una confirmada se cancela aunque ya empezó: el rival pudo no llegar.
    canCancel:
      role !== null && (state === "confirmada" || (isPending && isUpcoming)),
    showContact: role !== null && (state === "confirmada" || state === "jugada"),
    // Cada equipo califica al otro una vez; la base revisa que no repita.
    canRate: role !== null && state === "jugada",
  };
}

/** Donde se juega o, si todavía no se sabe, dónde se busca: "EUW / NA". */
export function describeServers({
  server,
  offeredServers,
}: {
  server: string | null;
  offeredServers: string[];
}): string {
  return server ?? offeredServers.join(" / ");
}
