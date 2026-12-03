"use server";

import { revalidatePath } from "next/cache";
import { isAdmin, requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import {
  playoffSeeding,
  startPayload,
  swissPairing,
  swissRoundPayload,
} from "@/lib/tournaments/bracket";
import { isCapturePath } from "@/lib/tournaments/capture";
import { tieOrder, toGames } from "@/lib/tournaments/match";
import {
  getMatch,
  getSeeding,
  getPlayInResult,
  getStageQualifiers,
  getSwissState,
} from "@/lib/tournaments/match-queries";
import { type Format } from "@/lib/tournaments/options";
import {
  closeStageSchema,
  stageIdSchema,
  reportSchema,
  resolveSchema,
  appealSchema,
  matchIdSchema,
  resolveAppealSchema,
  scheduleSchema,
  startSchema,
  tieSchema,
  tournamentIdSchema,
} from "@/lib/tournaments/schemas";

// La base vuelve a comprobar quién llama, el estado y el marcador.

const INVALID: FormState = { error: "Los datos no son válidos." };
const FORBIDDEN: FormState = { error: "No tienes permiso para hacer esto." };

async function canManage() {
  await requireProfile();
  return isAdmin();
}

/** La siembra y la llave se arman aquí y la base valida su forma (D19). */
export async function startTournament(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = startSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { torneo_id, mejor_de, mejor_de_final } = parsed.data;
  const supabase = await createClient();
  const [seeding, { data: tournament }] = await Promise.all([
    getSeeding(torneo_id),
    supabase
      .from("torneos")
      .select("formato, equipos_por_grupo")
      .eq("id", torneo_id)
      .maybeSingle(),
  ]);
  const format = tournament?.formato as Format | undefined;
  if (!format) return { error: "El torneo no existe." };
  if (seeding.length < 2) return { error: "Hacen falta al menos 2 equipos." };

  const { error } = await supabase.rpc("iniciar_torneo", {
    p_torneo_id: torneo_id,
    p_datos: startPayload(
      seeding.map(({ registrationId }) => registrationId),
      {
        bestOf: mejor_de,
        finalBestOf: mejor_de_final ?? mejor_de,
        format,
        groupSize: tournament?.equipos_por_grupo ?? undefined,
      },
    ),
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function finishTournament(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = tournamentIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("finalizar_torneo", {
    p_torneo_id: parsed.data.torneo_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

/** Del marcador elegido a los juegos de cada lado del partido. */
async function readResult(fields: {
  partido_id: number;
  ganador_id: number;
  marcador: string;
}) {
  const match = await getMatch(fields.partido_id, true);
  if (!match?.a || !match.b) return null;
  const winnerIsA = fields.ganador_id === match.a.participantId;
  if (!winnerIsA && fields.ganador_id !== match.b.participantId) return null;
  const games = toGames(fields.marcador, { winnerIsA, bestOf: match.bestOf });
  return games && { ...games, winner: fields.ganador_id };
}

const INVALID_SCORE: FormState = {
  error: "Elige un ganador y un marcador de este partido.",
};

export async function reportResult(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = reportSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const result = await readResult(parsed.data);
  if (!result) return INVALID_SCORE;
  const { partido_id, captura_ruta } = parsed.data;
  if (captura_ruta && !isCapturePath(partido_id, captura_ruta)) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("reportar_resultado", {
    p_partido_id: parsed.data.partido_id,
    p_ganador_id: result.winner,
    p_juegos_a: result.juegos_a ?? undefined,
    p_juegos_b: result.juegos_b ?? undefined,
    p_por_ausencia: result.por_ausencia,
    p_captura_ruta: captura_ruta ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Resultado enviado." };
}

export async function resolveMatch(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = resolveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const result = await readResult(parsed.data);
  if (!result) return INVALID_SCORE;

  const supabase = await createClient();
  const { error } = await supabase.rpc("resolver_partido", {
    p_partido_id: parsed.data.partido_id,
    p_ganador_id: result.winner,
    p_juegos_a: result.juegos_a ?? undefined,
    p_juegos_b: result.juegos_b ?? undefined,
    p_por_ausencia: result.por_ausencia,
    p_motivo: parsed.data.motivo,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Partido resuelto." };
}

export async function breakTie(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = tieSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const order = tieOrder(parsed.data.places);
  if (!order) return { error: "Da a cada equipo un puesto distinto, empezando en 1." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("desempatar_etapa", {
    p_etapa_id: parsed.data.etapa_id,
    p_participantes: order,
    p_motivo: parsed.data.motivo,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

/**
 * Cierra la fase de grupos o los play-ins y guarda la llave con los que pasan
 * (D23). En grupos, por posición; en play-ins, los que entraron directo y los
 * ganadores, en el orden de la siembra.
 */
export async function closeStage(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = closeStageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { etapa_id, mejor_de, mejor_de_final } = parsed.data;
  const playIns = await getPlayInResult(etapa_id);
  let seeded: number[];
  if (playIns.isPlayIn && playIns.tournamentId !== null) {
    const seeding = await getSeeding(playIns.tournamentId);
    seeded = seeding
      .map(({ registrationId }) => registrationId)
      .filter((id) => !playIns.entrants.has(id) || playIns.winners.has(id));
  } else {
    seeded = playoffSeeding(await getStageQualifiers(etapa_id));
  }
  if (seeded.length < 2) return { error: "Hacen falta al menos 2 clasificados." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cerrar_etapa", {
    p_etapa_id: etapa_id,
    p_datos: startPayload(seeded, {
      bestOf: mejor_de,
      finalBestOf: mejor_de_final,
      format: "eliminacion_directa",
    }),
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

/** Empareja la siguiente ronda de un suizo con la tabla actual. */
export async function generateRound(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = stageIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  let pairs;
  try {
    pairs = swissPairing(await getSwissState(parsed.data.etapa_id));
  } catch {
    return { error: "No hay forma de emparejar sin repetir un cruce." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("generar_ronda", {
    p_etapa_id: parsed.data.etapa_id,
    p_datos: swissRoundPayload(pairs),
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

/** Corrige un partido confirmado mientras lo siguiente no se juegue [S42]. */
export async function correctMatch(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = resolveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const result = await readResult(parsed.data);
  if (!result) return INVALID_SCORE;

  const supabase = await createClient();
  const { error } = await supabase.rpc("corregir_partido", {
    p_partido_id: parsed.data.partido_id,
    p_ganador_id: result.winner,
    p_motivo: parsed.data.motivo,
    p_por_ausencia: result.por_ausencia,
    p_juegos_a: result.juegos_a ?? undefined,
    p_juegos_b: result.juegos_b ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return { success: "Resultado corregido." };
}

/** El admin pone o quita la fecha y hora de un partido. */
export async function scheduleMatch(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = scheduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("programar_partido", {
    p_partido_id: parsed.data.partido_id,
    p_programado_en: parsed.data.programado_en ?? undefined,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/torneos", "layout");
  return {
    success: parsed.data.programado_en ? "Partido programado." : "Se quitó la hora.",
  };
}

/** El propietario, un manager o el capitán confirma que su equipo llegó. */
export async function checkIn(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const id = matchIdSchema.safeParse(Object.fromEntries(formData));
  if (!id.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("hacer_checkin", {
    p_partido_id: id.data.partido_id,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/torneos", "layout");
  return { success: "Check-in hecho." };
}

/** El propietario, un manager o el capitán apela por el resultado u otro problema. */
export async function appealMatch(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireProfile();
  const parsed = appealSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("apelar_partido", {
    p_partido_id: parsed.data.partido_id,
    p_tipo: parsed.data.tipo,
    p_descripcion: parsed.data.descripcion,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/torneos", "layout");
  return { success: "Apelación enviada. Un admin la revisará." };
}

/** El admin acepta o rechaza una apelación, siempre con respuesta. */
export async function resolveAppeal(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = resolveAppealSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("resolver_apelacion", {
    p_apelacion_id: parsed.data.apelacion_id,
    p_aceptar: parsed.data.aceptar,
    p_respuesta: parsed.data.respuesta,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/torneos", "layout");
  return { success: "Apelación resuelta." };
}
