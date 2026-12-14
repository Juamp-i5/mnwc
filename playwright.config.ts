import { defineConfig, devices } from "@playwright/test";
import { RIOT_API_KEY, RIOT_API_URL, RIOT_PORT } from "./e2e/riot-env";
import { getSupabaseEnv } from "./e2e/supabase-env";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
const supabase = getSupabaseEnv();

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // En GitHub, Playwright usaría solo uno.
  workers: process.env.CI ? 2 : undefined,
  // El runner propio del CI es más lento que GitHub: ahí sube el límite por prueba.
  timeout: Number(process.env.E2E_TIMEOUT_MS) || 30_000,
  expect: { timeout: Number(process.env.E2E_EXPECT_TIMEOUT_MS) || 5_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  // Las fechas se ven en la zona del navegador: una fija para que las
  // pruebas no dependan de dónde corren.
  use: {
    baseURL,
    locale: "es-MX",
    timezoneId: "America/Mexico_City",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node e2e/fake-riot.mts",
      url: RIOT_API_URL,
      reuseExistingServer: false,
      env: { PORT: String(RIOT_PORT), RIOT_API_KEY },
    },
    {
      command: `npm run build && npm start -- -p ${PORT}`,
      url: baseURL,
      timeout: 180_000,
      reuseExistingServer: false,
      // Tienen prioridad sobre .env.local, aunque apunte al remoto.
      env: {
        NEXT_PUBLIC_SUPABASE_URL: supabase.url,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabase.publishableKey,
        SUPABASE_SECRET_KEY: supabase.secretKey,
        RIOT_API_URL,
        RIOT_API_KEY,
      },
    },
  ],
});
