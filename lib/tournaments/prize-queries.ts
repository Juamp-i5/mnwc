import "server-only";
import { createClient } from "@/lib/supabase/server";
import { PROOF_BUCKET, type PrizeState } from "@/lib/tournaments/prize";

function fail(error: unknown): never {
  throw new Error("No se pudieron leer los premios", { cause: error });
}

/**
 * Premios del torneo con su comprobante. RLS solo muestra al admin y al
 * capitán que cobra; los enlaces duran una hora.
 */
export async function getPrizePayments(tournamentId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pagos_premios")
    .select(
      "id, monto_centavos, estado, comprobante_ruta, premios_torneo!pagos_premios_premio_fk(lugar), inscripciones!pagos_premios_inscripcion_fk(equipos(nombre, slug)), beneficiario:perfiles!pagos_premios_beneficiario_id_fkey(nombre_usuario)",
    )
    .eq("torneo_id", tournamentId)
    .order("id");
  if (error) fail(error);

  const paths = data.map(({ comprobante_ruta }) => comprobante_ruta).filter((path) => path !== null);
  const urls = new Map<string, string>();
  if (paths.length > 0) {
    const signed = await supabase.storage.from(PROOF_BUCKET).createSignedUrls(paths, 3600);
    if (signed.error) fail(signed.error);
    for (const { path, signedUrl } of signed.data) {
      if (path && signedUrl) urls.set(path, signedUrl);
    }
  }

  // Los CHECK de la base garantizan estos valores.
  return data.map((row) => ({
    id: row.id,
    place: row.premios_torneo.lugar,
    amount: row.monto_centavos,
    state: row.estado as PrizeState,
    team: row.inscripciones.equipos,
    beneficiary: row.beneficiario.nombre_usuario,
    proofUrl: row.comprobante_ruta ? (urls.get(row.comprobante_ruta) ?? null) : null,
  }));
}

export type PrizePayment = Awaited<ReturnType<typeof getPrizePayments>>[number];
