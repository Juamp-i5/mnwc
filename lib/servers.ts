import "server-only";
import { cache } from "react";
import { isServerCode, type ServerCode } from "@/lib/riot/servers";
import { createClient } from "@/lib/supabase/server";

export type Server = { code: ServerCode; name: string };

/** Los servidores de LoL, en el orden en que se muestran. */
export const getServers = cache(async (): Promise<Server[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("servidores")
    .select("codigo, nombre")
    .order("orden");
  if (error) throw new Error("No se pudieron leer los servidores", { cause: error });
  // Un servidor sin plataforma en la app no se ofrece: no se podría consultar.
  return data.flatMap(({ codigo, nombre }) =>
    isServerCode(codigo) ? [{ code: codigo, name: nombre }] : [],
  );
});
