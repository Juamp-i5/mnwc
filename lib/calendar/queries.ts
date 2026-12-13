import "server-only";
import { createClient } from "@/lib/supabase/server";
import { type AvailabilityState } from "@/lib/calendar/options";
import { SCRIM_FORMATS, type ScrimFormat } from "@/lib/scrims/status";

function fail(error: unknown): never {
  throw new Error("No se pudo leer el calendario", { cause: error });
}

export type CalendarTeam = { id: number; nombre: string; slug: string };

export type CalendarItem = {
  key: string;
  kind: "partido" | "scrim" | "evento" | "disponibilidad";
  title: string;
  /** Torneo, formato o nota, en una línea. */
  detail: string | null;
  startsAt: string;
  endsAt: string | null;
  href: string | null;
  team: string;
  /** Solo los eventos: para editarlos y borrarlos. */
  eventId?: number;
  /** Solo la disponibilidad. */
  state?: AvailabilityState;
  blockId?: number;
};

type Range = { from: string; to: string };
type Name = { nombre: string } | null;
type Side = { id: number; inscripciones: { equipo_id: number; equipos: Name } } | null;

async function events(teams: CalendarTeam[], { from, to }: Range): Promise<CalendarItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("eventos_equipos")
    .select("id, equipo_id, titulo, inicio_en, fin_en, nota")
    .in("equipo_id", teams.map(({ id }) => id))
    .gt("fin_en", from)
    .lt("inicio_en", to);
  if (error) fail(error);
  return data.map((row) => ({
    key: `evento-${row.id}`,
    kind: "evento",
    title: row.titulo,
    detail: row.nota,
    startsAt: row.inicio_en,
    endsAt: row.fin_en,
    href: null,
    team: teams.find(({ id }) => id === row.equipo_id)?.nombre ?? "",
    eventId: row.id,
  }));
}

async function scrims(teams: CalendarTeam[], { from, to }: Range): Promise<CalendarItem[]> {
  const ids = teams.map(({ id }) => id).join(",");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scrims")
    .select(
      "id, inicio_en, fin_en, formato, equipo_anfitrion_id, anfitrion:equipos!scrims_equipo_anfitrion_id_fkey(nombre), rival:equipos!scrims_equipo_rival_id_fkey(nombre)",
    )
    .in("estado", ["tomada", "confirmada", "jugada"])
    .or(`equipo_anfitrion_id.in.(${ids}),equipo_rival_id.in.(${ids})`)
    .gte("inicio_en", from)
    .lt("inicio_en", to);
  if (error) fail(error);
  return data.map((row) => {
    const isHost = teams.some(({ id }) => id === row.equipo_anfitrion_id);
    const [own, other] = isHost ? [row.anfitrion, row.rival] : [row.rival, row.anfitrion];
    return {
      key: `scrim-${row.id}`,
      kind: "scrim",
      title: `Scrim vs ${other?.nombre ?? "rival"}`,
      // Los CHECK de la base garantizan el formato.
      detail: SCRIM_FORMATS[row.formato as ScrimFormat],
      startsAt: row.inicio_en,
      endsAt: row.fin_en,
      href: `/scrims/${row.id}`,
      team: own?.nombre ?? "",
    };
  });
}

const SIDE = "id, inscripciones(equipo_id, equipos(nombre))";

async function matches(teams: CalendarTeam[], { from, to }: Range): Promise<CalendarItem[]> {
  const supabase = await createClient();
  const participants = await supabase
    .from("participantes_etapa")
    .select("id, inscripciones!inner(equipo_id)")
    .in("inscripciones.equipo_id", teams.map(({ id }) => id));
  if (participants.error) fail(participants.error);
  if (participants.data.length === 0) return [];

  const ids = participants.data.map(({ id }) => id).join(",");
  const { data, error } = await supabase
    .from("partidos")
    .select(
      `id, programado_en, mejor_de, etapas!inner(torneos!inner(slug, nombre)), a:participantes_etapa!partidos_participante_a_fk(${SIDE}), b:participantes_etapa!partidos_participante_b_fk(${SIDE})`,
    )
    .or(`participante_a_id.in.(${ids}),participante_b_id.in.(${ids})`)
    .gte("programado_en", from)
    .lt("programado_en", to);
  if (error) fail(error);
  return (data as unknown as {
    id: number;
    programado_en: string;
    mejor_de: number;
    etapas: { torneos: { slug: string; nombre: string } };
    a: Side;
    b: Side;
  }[]).map((row) => {
    const isA = teams.some(({ id }) => id === row.a?.inscripciones.equipo_id);
    const [own, other] = isA ? [row.a, row.b] : [row.b, row.a];
    const tournament = row.etapas.torneos;
    return {
      key: `partido-${row.id}`,
      kind: "partido",
      title: `Partido vs ${other?.inscripciones.equipos?.nombre ?? "por definir"}`,
      detail: `${tournament.nombre} · Al mejor de ${row.mejor_de}`,
      startsAt: row.programado_en,
      endsAt: null,
      href: `/torneos/${tournament.slug}/partidos/${row.id}`,
      team: own?.inscripciones.equipos?.nombre ?? "",
    };
  });
}

/**
 * Partidos programados, scrims tomadas o confirmadas y eventos de los equipos
 * dados, dentro del rango; los eventos, también si empezaron antes y siguen.
 * La RLS deja ver solo los equipos propios.
 */
export async function getCalendarItems(teams: CalendarTeam[], range: Range) {
  if (teams.length === 0) return [];
  const lists = await Promise.all([
    matches(teams, range),
    scrims(teams, range),
    events(teams, range),
  ]);
  return lists.flat();
}

export type AvailabilityBlock = {
  id: number;
  userId: string;
  startsAt: string;
  endsAt: string;
  state: AvailabilityState;
  note: string | null;
};

/**
 * Bloques que se enciman con el rango, aunque hayan empezado antes (duran
 * hasta 24 horas). La RLS solo deja ver los propios y los de compañeros.
 */
export async function getAvailability(userIds: string[], { from, to }: Range) {
  if (userIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bloques_disponibilidad")
    .select("id, perfil_id, inicio_en, fin_en, estado, nota")
    .in("perfil_id", userIds)
    .gt("fin_en", from)
    .lt("inicio_en", to)
    .order("inicio_en");
  if (error) fail(error);
  return data.map(
    (row): AvailabilityBlock => ({
      id: row.id,
      userId: row.perfil_id,
      startsAt: row.inicio_en,
      endsAt: row.fin_en,
      // Los CHECK de la base garantizan el estado.
      state: row.estado as AvailabilityState,
      note: row.nota,
    }),
  );
}
