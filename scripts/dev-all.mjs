// Enciende todo para desarrollar: Docker, Supabase local (con las migraciones
// nuevas aplicadas) y el servidor de Next. Uso: npm run dev:all
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const DOCKER_TIMEOUT_MS = 180_000;
const SUPABASE_EXCLUDE = "logflare,vector,imgproxy,edge-runtime,supavisor";
const isWindows = process.platform === "win32";

// En Windows `npx` es un .cmd y necesita shell; los argumentos son fijos de
// este archivo, así que se pasan como una sola línea.
function command(name, args) {
  return isWindows ? [[name, ...args].join(" "), [], { shell: true }] : [name, args, {}];
}

function run(name, args, { quiet = false } = {}) {
  const [cmd, cmdArgs, options] = command(name, args);
  const result = spawnSync(cmd, cmdArgs, { ...options, stdio: quiet ? "ignore" : "inherit" });
  return result.status === 0;
}

function dockerIsUp() {
  return run("docker", ["info"], { quiet: true });
}

function launchDockerDesktop() {
  if (isWindows) {
    const exe = "C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe";
    if (!existsSync(exe)) return false;
    spawn(exe, [], { detached: true, stdio: "ignore" }).unref();
    return true;
  }
  if (process.platform === "darwin") {
    return run("open", ["-a", "Docker"], { quiet: true });
  }
  return false;
}

async function ensureDocker() {
  if (dockerIsUp()) return;
  console.log("Docker apagado: abriendo Docker Desktop…");
  if (!launchDockerDesktop()) {
    throw new Error("No encontré Docker Desktop. Ábrelo a mano y vuelve a correr el comando.");
  }
  const deadline = Date.now() + DOCKER_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    if (dockerIsUp()) return;
  }
  throw new Error("Docker no arrancó en 3 minutos. Revisa Docker Desktop.");
}

function ensureSupabase() {
  if (!run("npx", ["supabase", "status"], { quiet: true })) {
    console.log("Encendiendo Supabase local…");
    if (!run("npx", ["supabase", "start", "-x", SUPABASE_EXCLUDE])) {
      throw new Error("Falló `supabase start`.");
    }
  }
  // Tras un `git pull` puede haber migraciones nuevas que la base local no tiene.
  if (!run("npx", ["supabase", "migration", "up"])) {
    throw new Error("Falló `supabase migration up`.");
  }
}

try {
  await ensureDocker();
  ensureSupabase();
  console.log("Listo: abre http://localhost:3000");
  const [cmd, cmdArgs, options] = command("npx", ["next", "dev"]);
  const next = spawn(cmd, cmdArgs, { ...options, stdio: "inherit" });
  next.on("exit", (code) => process.exit(code ?? 0));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
