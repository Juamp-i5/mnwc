import { randomUUID } from "node:crypto";
import { queryDatabase, runInDatabase } from "./database";
import { expect } from "./fixtures";
import { test } from "./tournaments";

test("un admin quita la foto de un jugador y queda auditado", async ({
  newAdmin,
  newPlayer,
}) => {
  const admin = await newAdmin();
  const player = await newPlayer();
  // La foto, directo en la base: subirla ya la prueba profiles.spec.
  await runInDatabase(
    `update public.perfiles set avatar_ruta = id || '/${randomUUID()}.webp'
     where nombre_usuario = '${player.username}'`,
  );

  // Un jugador cualquiera no ve el botón.
  await player.page.goto(`/jugadores/${player.username}`);
  await expect(
    player.page.getByRole("button", { name: /Quitar la foto/ }),
  ).toHaveCount(0);

  await admin.page.goto(`/jugadores/${player.username}`);
  await admin.page
    .getByRole("button", { name: `Quitar la foto de ${player.username}` })
    .click();
  const dialog = admin.page.getByRole("dialog", {
    name: `¿Quitar la foto de ${player.username}?`,
  });
  await dialog.getByLabel("Motivo").fill("Foto ofensiva");
  await dialog.getByRole("button", { name: "Quitar foto" }).click();
  // Sin foto, el botón (y su diálogo) desaparecen.
  await expect(
    admin.page.getByRole("button", {
      name: `Quitar la foto de ${player.username}`,
    }),
  ).toHaveCount(0);

  expect(
    await queryDatabase(
      `select a.motivo from privado.auditoria a
       join public.perfiles p on a.registro_id = p.id::text
       where a.accion = 'quitar_foto' and p.nombre_usuario = '${player.username}'
         and p.avatar_ruta is null`,
    ),
  ).toBe("Foto ofensiva");
});
