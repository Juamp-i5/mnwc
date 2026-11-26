import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { seedTeams } from "@/lib/tournaments/bracket";
import {
  type BracketSide,
  type MatchState,
  type ReviewReason,
} from "@/lib/tournaments/match";

function fail(error: unknown): never {
  throw new Error("No se pudieron leer los partidos", { cause: error });
}

const SIDE = "id, inscripciones(equipos(id, nombre, slug))";
const COLUMNS = `id, torneo_id, etapa_id, grupo, etapas(tipo), llave, ronda, posicion, mejor_de, estado, motivo_revision, juegos_a, juegos_b, por_ausencia, ganador_id, a:participantes_etapa!partidos_participante_a_fk(${SIDE}), b:participantes_etapa!partidos_participante_b_fk(${SIDE})`;

type Side = {
  id: number;
  inscripciones: { equipos: { id: number; nombre: string; slug: string } };
} | null;

type Row = {
  id: number;
  torneo_id: number;
  etapa_id: number;
  grupo: number | null;
  etapas: { tipo: string };
  llave: string;
  ronda: number;
  posicion: number;
  mejor_de: number;
  estado: string;
  motivo_revision: string | null;
  juegos_a: number | null;
  juegos_b: number | null;
  por_ausencia: boolean;
  ganador_id: number | null;
  a: Side;
  b: Side;
};

function toSide(side: Side) {
  return side && { participantId: side.id, team: side.inscripciones.equipos };
}

// Los CHECK de la base garantizan estos valores.
function toMatch(row: Row) {
  return {
    id: row.id,
    tournamentId: row.torneo_id,
    stageId: row.etapa_id,
    stageType: row.etapas.tipo as StageType,
    group: row.grupo,
    bracket: row.llave as BracketSide,
    round: row.ronda,
    position: row.posicion,
    bestOf: row.mejor_de,
    state: row.estado as MatchState,
    reviewReason: row.motivo_revision as ReviewReason | null,
    juegos_a: row.juegos_a,
    juegos_b: row.juegos_b,
    por_ausencia: row.por_ausencia,
    winnerId: row.ganador_id,
    a: toSide(row.a),
    b: toSide(row.b),
  };
}

export type Match = ReturnType<typeof toMatch>;

export type StageType = "eliminacion_directa" | "doble_eliminacion" | "round_robin" | "suizo";

/** Las etapas del torneo, en orden. */
export async function getStages(tournamentId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("etapas")
    .select("id, numero, tipo, estado, grupos, clasifican")
    .eq("torneo_id", tournamentId)
    .order("numero");
  if (error) fail(error);
  return data.map((row) => ({
    id: row.id,
    number: row.numero,
    type: row.tipo as StageType,
    state: row.estado,
    groups: row.grupos,
    qualifiers: row.clasifican,
  }));
}

export type Stage = Awaited<ReturnType<typeof getStages>>[number];

/** Posiciones de etapas con tabla (D22), por grupo y posición. */
export async function getStandingsTable(stageIds: number[]) {
  if (stageIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clasificaciones")
    .select("etapa_id, participante_id, grupo, jugados, ganados, perdidos, juegos_favor, juegos_contra, posicion")
    .in("etapa_id", stageIds)
    .order("grupo")
    .order("posicion")
    .order("participante_id");
  if (error) fail(error);
  // Las columnas de una vista llegan como opcionales; la vista siempre las llena.
  return data.map((row) => ({
    stageId: row.etapa_id!,
    participantId: row.participante_id!,
    group: row.grupo,
    played: row.jugados!,
    won: row.ganados!,
    lost: row.perdidos!,
    gamesFor: row.juegos_favor!,
    gamesAgainst: row.juegos_contra!,
    position: row.posicion!,
  }));
}

export type Standing = Awaited<ReturnType<typeof getStandingsTable>>[number];

/** La llave de eliminación directa, por ronda y posición. */
export async function getBracket(tournamentId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("partidos")
    .select(COLUMNS)
    .eq("torneo_id", tournamentId)
    .order("ronda")
    .order("posicion");
  if (error) fail(error);
  return (data as Row[]).map(toMatch);
}

/**
 * Partido visible para quien pregunta; null si no existe. Con sesión trae el
 * plazo, que anónimo no puede pedir.
 */
export const getMatch = cache(async (id: number, withDeadline: boolean) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("partidos")
    .select(withDeadline ? `${COLUMNS}, reportar_antes_de` : COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;
  const row = data as unknown as Row & { reportar_antes_de?: string | null };
  return { ...toMatch(row), deadline: row.reportar_antes_de ?? null };
});

/** Reportes del partido; RLS solo los muestra a sus capitanes y al admin. */
export async function getMatchReports(matchId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reportes_partido")
    .select("participante_id, ganador_id, juegos_a, juegos_b, por_ausencia, creado_en")
    .eq("partido_id", matchId)
    .order("id");
  if (error) fail(error);
  return data.map((row) => ({
    participantId: row.participante_id,
    winnerId: row.ganador_id,
    juegos_a: row.juegos_a,
    juegos_b: row.juegos_b,
    por_ausencia: row.por_ausencia,
    createdAt: row.creado_en,
  }));
}

/** Inscripciones confirmadas en orden de siembra [S34]. */
export async function getSeeding(tournamentId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inscripciones")
    .select("id, equipos(nombre), inscripciones_jugadores(rango_id)")
    .eq("torneo_id", tournamentId)
    .eq("estado", "confirmada")
    .eq("inscripciones_jugadores.tipo", "titular")
    .is("inscripciones_jugadores.retirado_en", null)
    .order("id");
  if (error) fail(error);

  const names = new Map(data.map((row) => [row.id, row.equipos.nombre]));
  return seedTeams(
    data.map((row) => ({
      registrationId: row.id,
      starterRankIds: row.inscripciones_jugadores.map(({ rango_id }) => rango_id),
    })),
  ).map((id) => ({ registrationId: id, team: names.get(id)! }));
}

/**
 * Los que pasan de una fase de grupos, con su grupo y posición. Si hay un
 * empate en el corte salen de más, y la base no deja cerrar la fase.
 */
export async function getStageQualifiers(stageId: number) {
  const supabase = await createClient();
  const [{ data: stage, error: stageError }, { data: entrants, error }, standings] =
    await Promise.all([
      supabase.from("etapas").select("clasifican").eq("id", stageId).maybeSingle(),
      supabase.from("participantes_etapa").select("id, inscripcion_id").eq("etapa_id", stageId),
      getStandingsTable([stageId]),
    ]);
  if (stageError) fail(stageError);
  if (error) fail(error);
  const registrations = new Map(entrants.map((row) => [row.id, row.inscripcion_id]));
  const cut = stage?.clasifican ?? 0;
  return standings
    .filter(({ position }) => position <= cut)
    .map(({ participantId, group, position }) => ({
      registrationId: registrations.get(participantId)!,
      group: group ?? 1,
      position,
    }));
}

/** Lugares finales, del campeón en adelante. */
export async function getStandings(tournamentId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inscripciones")
    .select("lugar, equipos(nombre, slug)")
    .eq("torneo_id", tournamentId)
    .eq("estado", "confirmada")
    .not("lugar", "is", null)
    .order("lugar")
    .order("id");
  if (error) fail(error);
  return data.map((row) => ({ place: row.lugar!, team: row.equipos }));
}
