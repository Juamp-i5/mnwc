// Aparte de schemas.ts para que el navegador no cargue Zod.

/** Id de una scrim en la URL: solo dígitos, sin ceros a la izquierda. */
export const SCRIM_ID_PATTERN = /^[1-9]\d{0,15}$/;

export const SCRIM_FORMATS = {
  BO1: "Mejor de 1",
  BO3: "Mejor de 3",
  BO5: "Mejor de 5",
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
 * Qué ve y qué puede hacer quien capitanea los equipos `captained`. La base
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
  };
}
