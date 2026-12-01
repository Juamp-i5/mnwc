/** Los de jugadores_equipos_cargo_ck. */
export const POSITIONS = {
  propietario: "Propietario",
  manager: "Manager",
} as const;

export type Position = keyof typeof POSITIONS;

type Member = { position: Position | null; isCaptain: boolean };

/**
 * Lo que la interfaz ofrece a cada miembro; la base lo vuelve a comprobar.
 * Propietario y manager administran; el capitán, como etiqueta, solo reporta.
 */
export function permissionsFor({ position, isCaptain }: Member) {
  const canManage = position !== null;
  return {
    isOwner: position === "propietario",
    canManage,
    canReport: canManage || isCaptain,
  };
}

/** "Propietario · Capitán", "Manager", "Capitán" o vacío. */
export function describeTitles({ position, isCaptain }: Member) {
  return [position && POSITIONS[position], isCaptain && "Capitán"]
    .filter(Boolean)
    .join(" · ");
}
