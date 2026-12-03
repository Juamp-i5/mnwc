const CONSTRAINT_MESSAGES = {
  equipos_nombre_uk: "Ya existe un equipo con ese nombre.",
  equipos_tag_uk: "Ese tag ya lo usa otro equipo.",
  resenas_scrims_scrim_equipo_uk: "Tu equipo ya calificó esta scrim.",
  apelaciones_abierta_uk: "Tu equipo ya tiene una apelación abierta en este partido.",
  invitaciones_equipos_pendiente_uk: "Ya tiene una invitación pendiente.",
  jugadores_equipos_miembro_uk: "El jugador ya está en el equipo.",
  cuentas_riot_perfil_region_uk: "Ya tienes una cuenta vinculada en ese servidor.",
};

/** Traduce un error de la base sin mostrar detalles internos. */
export function databaseErrorMessage(error: { code: string; message: string }) {
  // P0001: mensajes en español que lanzan nuestras funciones.
  if (error.code === "P0001") return `${error.message}.`;
  if (error.code === "42501") return "No tienes permiso para hacer esto.";
  // 23P01: un bloque de disponibilidad se encima con otro del mismo jugador.
  if (error.code === "23P01" && error.message.includes("bloques_disponibilidad_horario_uk")) {
    return "Ya marcaste parte de ese horario. Borra el bloque que se encima y vuelve a marcarlo.";
  }
  if (error.code === "23505") {
    for (const [constraint, message] of Object.entries(CONSTRAINT_MESSAGES)) {
      if (error.message.includes(constraint)) return message;
    }
  }
  return "No se pudo completar. Inténtalo de nuevo.";
}
