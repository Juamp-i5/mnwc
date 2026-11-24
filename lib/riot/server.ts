import "server-only";
import { cache } from "react";
import { createRiotApi } from "@/lib/riot/api";
import { hasRiotKeys, type Rank } from "@/lib/riot/rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Léelo después de la sesión: así se evalúa en cada petición, no en el build. */
export function isRiotEnabled() {
  return hasRiotKeys(process.env);
}

export function getRiotApi() {
  return createRiotApi({
    apiKey: process.env.RIOT_API_KEY!,
    baseUrl: process.env.RIOT_API_URL,
  });
}

function fail(error: unknown): never {
  throw new Error("No se pudo leer la cuenta de Riot", { cause: error });
}

export async function getLinkedAccount(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cuentas_riot")
    .select("nombre_juego, etiqueta, rangos(liga, division)")
    .eq("perfil_id", userId)
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;

  return {
    riotId: `${data.nombre_juego}#${data.etiqueta}`,
    rank: data.rangos
      ? [data.rangos.liga, data.rangos.division].filter(Boolean).join(" ")
      : "Sin clasificar",
  };
}

/** Verificación pendiente, o la última si falló; null si no hay. */
export const getVerification = cache(async (userId: string) => {
  const { data, error } = await createAdminClient()
    .rpc("leer_verificacion_riot", { p_perfil_id: userId })
    .maybeSingle();
  if (error) fail(error);
  if (!data) return null;

  return {
    riotId: `${data.nombre_juego}#${data.etiqueta}`,
    iconId: data.icono_id,
    isRetry: data.comprobaciones === 1,
    nextAt: data.siguiente_en,
    waitSeconds: data.espera_s,
    failed: data.fallida,
  };
});

/** Id en la tabla rangos; undefined si no está clasificado. */
export async function getRankId(rank: Rank | null) {
  if (!rank) return undefined;

  const supabase = await createClient();
  const query = supabase.from("rangos").select("id").eq("liga", rank.league);
  const { data, error } = await (
    rank.division === null
      ? query.is("division", null)
      : query.eq("division", rank.division)
  ).single();
  if (error) fail(error);
  return data.id;
}
