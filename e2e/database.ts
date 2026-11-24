import { execFile } from "node:child_process";
import { promisify } from "node:util";

/** Solo la base local: es un contenedor de Docker. */
export async function runInDatabase(sql: string) {
  await promisify(execFile)("docker", [
    ...["exec", "supabase_db_mnwc", "psql", "-U", "postgres"],
    ...["-v", "ON_ERROR_STOP=1", "-qc", sql],
  ]);
}
