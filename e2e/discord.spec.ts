import { randomUUID } from "node:crypto";
import { runInDatabase } from "./database";
import { expect, test, text } from "./fixtures";
import { saveBar, saveChanges } from "./profile-edit";

/** Simula que el jugador entró con Discord: Discord no se puede usar en pruebas. */
async function linkDiscordIdentity(username: string, discord: string) {
  await runInDatabase(
    `insert into auth.identities (provider_id, user_id, identity_data, provider)
     select '${randomUUID()}', p.id, jsonb_build_object('full_name', '${discord}'), 'discord'
     from public.perfiles p where p.nombre_usuario = '${username}'`,
  );
}

test("el Discord se muestra solo si el jugador lo elige y solo a quien tiene sesión", async ({
  newPlayer,
  page: anonymous,
}) => {
  const player = await newPlayer();
  const viewer = await newPlayer();
  const discord = `lobo_${randomUUID().slice(0, 6)}`;
  await linkDiscordIdentity(player.username, discord);
  const copy = { name: `Copiar el Discord ${discord}` };

  // En Editar perfil lo ve vinculado y sin mostrar.
  await player.page.goto("/perfil");
  const links = player.page.getByRole("region", { name: "Redes" });
  await expect(links.getByText(`Discord: ${discord}`)).toBeVisible();
  const show = links.getByRole("checkbox", { name: "Mostrar mi Discord en mi perfil" });
  await expect(show).not.toBeChecked();

  // Apagada por defecto: nadie lo ve en su perfil, ni él mismo.
  for (const { page } of [viewer, player]) {
    await page.goto(`/jugadores/${player.username}`);
    await expect(page.getByRole("heading", { level: 1, name: player.username })).toBeVisible();
    await expect(page.getByRole("button", copy)).toHaveCount(0);
  }
  await player.page.goto("/perfil");

  await show.check();
  await saveChanges(player.page);
  await expect(saveBar(player.page).getByText("Cambios guardados.")).toBeVisible();

  // Con sesión lo ve y lo copia.
  await viewer.context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await viewer.page.goto(`/jugadores/${player.username}`);
  await viewer.page.getByRole("button", copy).click();
  await expect(text(viewer.page, `Copiado: ${discord}`)).toBeAttached();
  expect(await viewer.page.evaluate(() => navigator.clipboard.readText())).toBe(discord);

  // Sin sesión, nunca.
  await anonymous.goto(`/jugadores/${player.username}`);
  await expect(anonymous.getByRole("heading", { level: 1, name: player.username })).toBeVisible();
  await expect(anonymous.getByRole("button", copy)).toHaveCount(0);
});

test("sin Discord, Editar perfil ofrece vincularlo", async ({ newPlayer }) => {
  const { page, username } = await newPlayer();
  await page.goto("/perfil");
  const links = page.getByRole("region", { name: "Redes" });
  await expect(links.getByText("Discord sin vincular")).toBeVisible();
  await expect(links.getByRole("button", { name: "Vincular Discord" })).toBeVisible();
  await expect(links.getByRole("checkbox")).toHaveCount(0);
  await page.goto(`/jugadores/${username}`);
  await expect(page.getByRole("button", { name: /Copiar el Discord/ })).toHaveCount(0);
});
