"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { type RiotFailure } from "@/lib/riot/api";
import { RANK_REFRESH_MINUTES } from "@/lib/riot/ladder";
import { riotIdSchema } from "@/lib/riot/rules";
import { isServerCode } from "@/lib/riot/servers";
import {
  findRecentGames,
  getRankId,
  getRiotApi,
  isRiotEnabled,
  saveSoloStats,
} from "@/lib/riot/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { type Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/teams/schemas";

export type RiotFormState = { error?: string; riotId?: string; server?: string };

// Solo se revalida si la acción funciona: al revalidar se pierde el mensaje.

const DISABLED = "Vincular cuentas de Riot no está disponible.";

const FAILURES: Record<Exclude<RiotFailure, "not_found">, string> = {
  busy: "Riot recibió demasiadas consultas. Espera un minuto.",
  unavailable: "No se pudo consultar a Riot. Inténtalo más tarde.",
};

function failureMessage(reason: RiotFailure, notFound: string) {
  return reason === "not_found" ? notFound : FAILURES[reason];
}

export async function findRiotAccount(
  _state: RiotFormState,
  formData: FormData,
): Promise<RiotFormState> {
  const { userId } = await requireProfile();
  if (!isRiotEnabled()) return { error: DISABLED };

  const raw = formData.get("riot_id");
  const riotId = typeof raw === "string" ? raw : "";
  const server = formData.get("servidor");
  if (!isServerCode(server)) return { riotId, error: "Elige el servidor de la cuenta." };
  const parsed = riotIdSchema.safeParse(raw);
  if (!parsed.success) {
    return { riotId, server, error: parsed.error.issues[0].message };
  }

  const admin = createAdminClient();
  const attempt = await admin.rpc("registrar_intento_riot", {
    p_perfil_id: userId,
  });
  if (attempt.error) {
    return { riotId, server, error: databaseErrorMessage(attempt.error) };
  }

  const riot = getRiotApi();
  const account = await riot.findAccount(parsed.data);
  if (!account.ok) {
    const notFound = "No existe una cuenta con ese Riot ID.";
    return { riotId, server, error: failureMessage(account.reason, notFound) };
  }
  const { puuid, gameName, tagLine } = account.data;

  const icon = await riot.findIcon(puuid, server);
  if (!icon.ok) {
    const notFound = `Esa cuenta no juega en ${server}.`;
    return { riotId, server, error: failureMessage(icon.reason, notFound) };
  }

  const { error } = await admin.rpc("iniciar_verificacion_riot", {
    p_perfil_id: userId,
    p_puuid: puuid,
    p_nombre_juego: gameName,
    p_etiqueta: tagLine,
    p_region: server,
    p_icono_actual: icon.data,
  });
  if (error) return { riotId, server, error: databaseErrorMessage(error) };

  revalidatePath("/perfil/riot");
  return {};
}

type PendingAccount =
  Database["public"]["Functions"]["registrar_comprobacion_riot"]["Returns"][number];

/** Vincula si el ícono coincide; devuelve si lo hizo. */
async function linkIfIconMatches(userId: string, pending: PendingAccount) {
  // La base solo guarda servidores que existen.
  if (!isServerCode(pending.region)) return false;
  const riot = getRiotApi();
  const icon = await riot.findIcon(pending.puuid, pending.region);
  if (!icon.ok || icon.data !== pending.icono_id) return false;

  const stats = await riot.findSoloStats(pending.puuid, pending.region);
  if (!stats.ok) return false;

  const { error } = await createAdminClient().rpc("vincular_cuenta_riot", {
    p_perfil_id: userId,
    p_puuid: pending.puuid,
    p_nombre_juego: pending.nombre_juego,
    p_etiqueta: pending.etiqueta,
    p_region: pending.region,
    p_metodo: "icono",
    p_rango_id: await getRankId(stats.data?.rank ?? null),
  });
  if (error) {
    console.error(`Riot vincular: ${error.code}`);
    return false;
  }

  // LP, victorias y derrotas, para el ladder; si falla, el rango ya quedó.
  const { data: account } = await createAdminClient()
    .from("cuentas_riot")
    .select("id")
    .eq("puuid", pending.puuid)
    .single();
  if (account) {
    const recent = await findRecentGames(pending.puuid, pending.region);
    await saveSoloStats(account.id, stats.data, recent).catch(() => undefined);
  }
  return true;
}

/**
 * Si ya toca, comprueba y guarda el resultado. La base decide cuándo toca y si
 * un fallo es definitivo.
 */
async function checkPendingAccount(userId: string) {
  const admin = createAdminClient();
  const { data: pending, error } = await admin
    .rpc("registrar_comprobacion_riot", { p_perfil_id: userId })
    .maybeSingle();
  if (error) throw new Error("No se pudo comprobar", { cause: error });
  if (!pending || (await linkIfIconMatches(userId, pending))) return;

  const failed = await admin.rpc("fallar_verificacion_riot", {
    p_perfil_id: userId,
    p_puuid: pending.puuid,
  });
  // Si no se guarda, el fallo llega al vencer.
  if (failed.error) console.error(`Riot fallar: ${failed.error.code}`);
}

export async function checkRiotIcon() {
  const { userId } = await requireProfile();
  if (!isRiotEnabled()) return;

  await checkPendingAccount(userId);
  // El aviso puede aparecer en cualquier página.
  revalidatePath("/", "layout");
}

export async function unlinkRiotAccount(
  _state: RiotFormState,
  formData: FormData,
): Promise<RiotFormState> {
  await requireProfile();
  const id = idSchema.safeParse(formData.get("cuenta_id"));
  if (!id.success) return { error: "La cuenta no es válida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("desvincular_cuenta_riot", {
    p_cuenta_id: id.data,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/perfil/riot");
  return {};
}

/**
 * Vuelve a leer su rango de Riot. La base aparta el turno antes de consultar
 * (cada cuenta, como mucho cada 10 minutos, y un cupo para todo el sitio). Si
 * Riot falla, lo devuelve con un minuto de espera; con 429 no, porque la clave
 * ya está saturada, y el jugador espera los 10 minutos.
 */
export async function refreshRiotRank(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { userId } = await requireProfile();
  if (!isRiotEnabled()) return { error: DISABLED };
  const id = idSchema.safeParse(formData.get("cuenta_id"));
  if (!id.success) return { error: "La cuenta no es válida." };

  // El puuid es privado: lo devuelve la base con la llave secreta, y solo si es suya.
  const admin = createAdminClient();
  const { data: turn, error } = await admin
    .rpc("apartar_actualizacion_rango", { p_perfil_id: userId, p_cuenta_id: id.data })
    .single();
  if (error) return { error: databaseErrorMessage(error) };
  if (!isServerCode(turn.region)) return { error: "La cuenta no es válida." };

  const stats = await getRiotApi().findSoloStats(turn.puuid, turn.region);
  if (!stats.ok) {
    // Con 429 la clave ya está saturada: el turno se queda los 10 minutos.
    if (stats.reason === "busy") {
      return {
        error: `Riot recibió demasiadas consultas. Puedes volver a pedirlo en ${RANK_REFRESH_MINUTES} minutos.`,
      };
    }
    const returned = await admin.rpc("devolver_actualizacion_rango", {
      p_cuenta_id: id.data,
      p_pedido_en: turn.pedido_en,
    });
    // Si no se devuelve, el turno vence a los 10 minutos.
    if (returned.error) console.error(`Riot devolver turno: ${returned.error.code}`);
    return { error: failureMessage(stats.reason, FAILURES.unavailable) };
  }
  const recent = await findRecentGames(turn.puuid, turn.region);
  await saveSoloStats(id.data, stats.data, recent);

  revalidatePath("/", "layout");
  return { success: "Rango actualizado." };
}
