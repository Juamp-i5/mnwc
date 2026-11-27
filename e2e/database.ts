import { execFile } from "node:child_process";
import { promisify } from "node:util";

/** Solo la base local: es un contenedor de Docker. */
export async function runInDatabase(sql: string) {
  await promisify(execFile)("docker", [
    ...["exec", "supabase_db_mnwc", "psql", "-U", "postgres"],
    ...["-v", "ON_ERROR_STOP=1", "-qc", sql],
  ]);
}

/** Como runInDatabase, pero devuelve el resultado: un valor por línea. */
export async function queryDatabase(sql: string) {
  const { stdout } = await promisify(execFile)("docker", [
    ...["exec", "supabase_db_mnwc", "psql", "-U", "postgres"],
    ...["-v", "ON_ERROR_STOP=1", "-tAc", sql],
  ]);
  return stdout.trim();
}
