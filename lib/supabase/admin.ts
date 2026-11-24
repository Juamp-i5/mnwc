import "server-only";
import { createClient } from "@supabase/supabase-js";
import { type Database } from "./database.types";

/**
 * Usa la llave secreta, que ignora RLS: verifica antes la sesión y llama solo
 * a funciones de service_role.
 */
export function createAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
