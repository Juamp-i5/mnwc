import { checkAccessibility } from "./accessibility";
import { test } from "./fixtures";
import { createTeam } from "./teams";

const PUBLIC_PATHS = ["/", "/torneos", "/auth/login", "/auth/error", "/terminos"];

for (const path of PUBLIC_PATHS) {
  test(`${path} es accesible`, async ({ page }) => {
    await checkAccessibility(page, path);
  });
}

test("/perfil/crear es accesible", async ({ newAccount }) => {
  const { page } = await newAccount();
  await checkAccessibility(page, "/perfil/crear");
});

// Una prueba por página: así el reporte dice cuál falla y ninguna se acerca
// al límite de tiempo.
for (const path of ["/perfil", "/equipos", "/equipos/crear"]) {
  test(`${path} es accesible`, async ({ newPlayer }) => {
    const { page } = await newPlayer();
    await checkAccessibility(page, path);
  });
}

for (const [name, suffix] of [
  ["la página del equipo", ""],
  ["editar el equipo", "/editar"],
] as const) {
  test(`${name} es accesible`, async ({ newPlayer }) => {
    const { page } = await newPlayer();
    const team = await createTeam(page);
    await checkAccessibility(page, `${team.path}${suffix}`);
  });
}
