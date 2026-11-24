import { execSync } from "node:child_process";

type SupabaseEnv = {
  url: string;
  publishableKey: string;
  secretKey: string;
};

const LOCAL_HOSTS = ["127.0.0.1", "localhost"];

/** Valores de Supabase local. Falla si la URL no es local: nunca toca MNWC. */
export function getSupabaseEnv(): SupabaseEnv {
  // Los procesos de prueba heredan el resultado y no vuelven a pedirlo.
  process.env.E2E_SUPABASE ??= JSON.stringify(readStatus());
  const env = JSON.parse(process.env.E2E_SUPABASE) as SupabaseEnv;

  if (!LOCAL_HOSTS.includes(new URL(env.url).hostname)) {
    throw new Error("Las pruebas solo corren contra Supabase local.");
  }
  return env;
}

function readStatus(): SupabaseEnv {
  const cli = process.env.SUPABASE_CLI ?? "supabase";
  let output: string;
  try {
    output = execSync(`npx --yes ${cli} status -o env`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error("Enciende Docker y corre: npx supabase start");
  }

  const read = (name: string) => {
    const value = output.match(new RegExp(`^${name}="?([^"\r\n]+)`, "m"))?.[1];
    if (!value) throw new Error(`Supabase local no informó ${name}.`);
    return value;
  };
  return {
    url: read("API_URL"),
    publishableKey: read("PUBLISHABLE_KEY"),
    secretKey: read("SECRET_KEY"),
  };
}
