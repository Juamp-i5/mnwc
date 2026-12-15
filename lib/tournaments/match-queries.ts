import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { seedTeams } from "@/lib/tournaments/bracket";
import { CAPTURE_BUCKET } from "@/lib/tournaments/capture";
import {
  type BracketSide,
  type MatchState,
  type ReviewReason,
} from "@/lib/tournaments/match";
import { stripWindowStart } from "@/lib/tournaments/strip";

function fail(error: unknown): never {
  throw new Error("No se pudieron leer los partidos", { cause: error });
}

const SIDE = "id, inscripciones(equipos(id, nombre, slug, logo_ruta, tag))";
const COLUMNS = `id, torneo_id, etapa_id, grupo, etapas(tipo), llave, ronda, posicion, mejor_de, programado_en, estado, motivo_revision, juegos_a, juegos_b, por_ausencia, ganador_id, a:participantes_etapa!partidos_participante_a_fk(${SIDE}), b:participantes_etapa!partidos_participante_b_fk(${SIDE})`;

type Side = {
  id: number;
  inscripciones: {
    equipos: { id: number; nombre: string; slug: string; logo_ruta: string | null; tag: string | null };
  };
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
  programado_en: string | null;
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
    /** Fecha y hora que puso el admin; nula si no tiene. */
    scheduledAt: row.programado_en,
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
    .select("id, numero, tipo, estado, grupos, clasifican, rondas")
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
    rounds: row.rondas,
  }));
}

export type Stage = Awaited<ReturnType<typeof getStages>>[number];

/** Posiciones de etapas con tabla (D22), por grupo y posición. */
export async function getStandingsTable(stageIds: number[]) {
  if (stageIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clasificaciones")
    .select("etapa_id, participante_id, grupo, jugados, ganados, perdidos, juegos_favor, juegos_contra, posicion, buchholz")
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
    buchholz: row.buchholz!,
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
    .select(
      withDeadline
        ? `${COLUMNS}, reportar_antes_de, checkin_abre_en, checkin_cierra_en`
        : COLUMNS,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;
  const row = data as unknown as Row & {
    reportar_antes_de?: string | null;
    checkin_abre_en?: string | null;
    checkin_cierra_en?: string | null;
  };
  return {
    ...toMatch(row),
    deadline: row.reportar_antes_de ?? null,
    checkInOpensAt: row.checkin_abre_en ?? null,
    checkInClosesAt: row.checkin_cierra_en ?? null,
  };
});

/** Los lados del partido que ya hicieron check-in. */
export async function getCheckIns(matchId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("checkins_partido")
    .select("participante_id")
    .eq("partido_id", matchId);
  if (error) fail(error);
  return new Set(data.map(({ participante_id }) => participante_id));
}

/** Reportes del partido; RLS solo los muestra a sus capitanes y al admin. */
export async function getMatchReports(matchId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reportes_partido")
    .select("participante_id, ganador_id, juegos_a, juegos_b, por_ausencia, captura_ruta, creado_en")
    .eq("partido_id", matchId)
    .order("id");
  if (error) fail(error);
  return data.map((row) => ({
    participantId: row.participante_id,
    winnerId: row.ganador_id,
    juegos_a: row.juegos_a,
    juegos_b: row.juegos_b,
    por_ausencia: row.por_ausencia,
    capturePath: row.captura_ruta,
    createdAt: row.creado_en,
  }));
}

/** Enlaces de una hora a las capturas; Storage solo los da a quien puede verlas. */
export async function getCaptureUrls(paths: string[]) {
  if (paths.length === 0) return new Map<string, string>();
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(CAPTURE_BUCKET)
    .createSignedUrls(paths, 3600);
  if (error) fail(error);
  const urls = new Map<string, string>();
  for (const { path, signedUrl } of data) {
    if (path && signedUrl) urls.set(path, signedUrl);
  }
  return urls;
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

/** Lo que necesita swissPairing: tabla, cruces jugados y descansos, en semillas. */
export async function getSwissState(stageId: number) {
  const supabase = await createClient();
  const [entrants, matches, standings] = await Promise.all([
    supabase.from("participantes_etapa").select("id, semilla").eq("etapa_id", stageId),
    supabase
      .from("partidos")
      .select("participante_a_id, participante_b_id, estado")
      .eq("etapa_id", stageId),
    getStandingsTable([stageId]),
  ]);
  if (entrants.error) fail(entrants.error);
  if (matches.error) fail(matches.error);
  const seed = new Map(entrants.data.map((row) => [row.id, row.semilla]));
  const played: [number, number][] = [];
  const byes: number[] = [];
  for (const match of matches.data) {
    const a = seed.get(match.participante_a_id!)!;
    if (match.participante_b_id === null) byes.push(a);
    else played.push([a, seed.get(match.participante_b_id)!]);
  }
  const ranking = standings
    .map(({ participantId, position }) => ({ position, seed: seed.get(participantId)! }))
    .sort((x, y) => x.position - y.position || x.seed - y.seed)
    .map(({ seed: value }) => value);
  return { ranking, played, byes };
}

/** Quiénes jugaron unos play-ins y quiénes los ganaron, por inscripción. */
export async function getPlayInResult(stageId: number) {
  const supabase = await createClient();
  const [stage, entrants, matches] = await Promise.all([
    supabase.from("etapas").select("torneo_id, tipo").eq("id", stageId).maybeSingle(),
    supabase.from("participantes_etapa").select("id, inscripcion_id").eq("etapa_id", stageId),
    supabase.from("partidos").select("ganador_id").eq("etapa_id", stageId),
  ]);
  if (stage.error) fail(stage.error);
  if (entrants.error) fail(entrants.error);
  if (matches.error) fail(matches.error);
  const registration = new Map(entrants.data.map((row) => [row.id, row.inscripcion_id]));
  return {
    tournamentId: stage.data?.torneo_id ?? null,
    isPlayIn: stage.data?.tipo === "eliminacion_directa",
    entrants: new Set(registration.values()),
    winners: new Set(
      matches.data
        .map(({ ganador_id }) => ganador_id && registration.get(ganador_id))
        .filter((id): id is number => typeof id === "number"),
    ),
  };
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

export type AppealType = "resultado" | "otro";
export type AppealState = "abierta" | "aceptada" | "rechazada";

/** Apelaciones de un partido; RLS solo las muestra a sus equipos y al admin. */
export async function getAppeals(matchId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("apelaciones")
    .select("id, participante_id, tipo, descripcion, estado, respuesta, creado_en")
    .eq("partido_id", matchId)
    .order("creado_en");
  if (error) fail(error);
  // Los CHECK de la base garantizan estos valores.
  return data.map((row) => ({
    id: row.id,
    participantId: row.participante_id,
    type: row.tipo as AppealType,
    description: row.descripcion,
    state: row.estado as AppealState,
    answer: row.respuesta,
    createdAt: row.creado_en,
  }));
}

/** Las abiertas del torneo, para el admin: de la más vieja a la más nueva. */
export async function getOpenAppeals(tournamentId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("apelaciones")
    .select("id, partido_id, tipo, creado_en, partidos!inner(torneo_id)")
    .eq("estado", "abierta")
    .eq("partidos.torneo_id", tournamentId)
    .order("creado_en");
  if (error) fail(error);
  return data.map((row) => ({
    id: row.id,
    matchId: row.partido_id,
    type: row.tipo as AppealType,
    createdAt: row.creado_en,
  }));
}

const STRIP_COLUMNS = `id, estado, programado_en, listo_en, mejor_de, etapas!inner(torneos!inner(slug, nombre, estado, inicio_en)), a:participantes_etapa!partidos_participante_a_fk(${SIDE}), b:participantes_etapa!partidos_participante_b_fk(${SIDE})`;

type StripRow = {
  id: number;
  estado: string;
  programado_en: string | null;
  listo_en: string | null;
  mejor_de: number;
  etapas: { torneos: { slug: string; nombre: string; inicio_en: string } };
  a: Side;
  b: Side;
};

/**
 * Partidos de torneos en curso, con los dos rivales, que están por jugarse
 * o en juego, para la barra del encabezado. La hora efectiva, el orden y el
 * corte los decide stripMatches; aquí solo se descarta lo que nunca saldría,
 * para que no ocupe el tope.
 */
export async function getStripCandidates(now: Date) {
  const start = stripWindowStart(now).toISOString();
  const supabase = await createClient();
  const base = () =>
    supabase
      .from("partidos")
      .select(STRIP_COLUMNS)
      .in("estado", ["pendiente", "listo"])
      .eq("etapas.torneos.estado", "en_curso")
      .not("participante_a_id", "is", null)
      .not("participante_b_id", "is", null);
  // La hora de un listo es greatest(listo_en, coalesce(programado_en, inicio
  // del torneo)): sale si alguna de las dos cae en la ventana. Un pendiente
  // solo sale con hora futura. Cada rama va acotada por la ventana para que
  // los listos viejos no ocupen el tope de 40.
  const [byMatch, byTournament] = await Promise.all([
    base()
      .or(
        [
          `and(estado.eq.listo,listo_en.gte.${start})`,
          `and(estado.eq.listo,programado_en.gte.${start})`,
          `programado_en.gte.${now.toISOString()}`,
        ].join(","),
      )
      // Si hay más de 40, como en stripMatches: primero los listos («listo» va
      // antes que «pendiente»; sin hora o con la más antigua, que son los que
      // están en juego) y luego los pendientes más próximos.
      .order("estado", { ascending: true })
      .order("programado_en", { ascending: true, nullsFirst: true })
      .order("listo_en", { ascending: false, nullsFirst: false })
      .limit(40),
    // Listos sin hora cuya hora es el inicio del torneo: un torneo que se
    // inició antes de su inicio_en. PostgREST no deja poner esta condición,
    // que es de otra tabla, en el OR de arriba.
    base()
      .eq("estado", "listo")
      .is("programado_en", null)
      .gte("etapas.torneos.inicio_en", start)
      .order("listo_en", { ascending: false, nullsFirst: false })
      .limit(40),
  ]);
  if (byMatch.error) fail(byMatch.error);
  if (byTournament.error) fail(byTournament.error);
  const data = [...byMatch.data, ...byTournament.data];
  return (data as unknown as StripRow[]).map((row) => ({
    id: row.id,
    state: row.estado as MatchState,
    scheduledAt: row.programado_en,
    readyAt: row.listo_en,
    tournamentStartsAt: row.etapas.torneos.inicio_en,
    bestOf: row.mejor_de,
    tournament: { slug: row.etapas.torneos.slug, name: row.etapas.torneos.nombre },
    a: row.a!.inscripciones.equipos,
    b: row.b!.inscripciones.equipos,
  }));
}
