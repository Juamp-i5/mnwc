import { randomUUID } from "node:crypto";
import { runInDatabase } from "./database";
import { expect, test, text } from "./fixtures";

/** Simula que el jugador entró con Discord: Discord no se puede usar en pruebas. */
async function linkDiscordIdentity(username: string, discord: string) {
  await runInDatabase(
    `insert into auth.identities (provider_id, user_id, identity_data, provider)
     select '${randomUUID()}', p.id, jsonb_build_object('full_name', '${discord}'), 'discord'
     from public.perfiles p where p.nombre_usuario = '${username}'`,
  );
}

test("el Discord vinculado sale en el perfil y se copia al picarle", async ({
  newPlayer,
  page: visitor,
  context,
}) => {
  const player = await newPlayer();
  const discord = `lobo_${randomUUID().slice(0, 6)}`;
  await linkDiscordIdentity(player.username, discord);

  // En Editar perfil lo ve vinculado.
  await player.page.goto("/perfil");
  await expect(
    player.page.getByRole("region", { name: "Redes" }).getByText(`Discord: ${discord}`),
  ).toBeVisible();

  // Cualquiera lo ve en su perfil público y lo copia.
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await visitor.goto(`/jugadores/${player.username}`);
  await visitor.getByRole("button", { name: `Copiar el Discord ${discord}` }).click();
  await expect(text(visitor, `Copiado: ${discord}`)).toBeAttached();
  expect(await visitor.evaluate(() => navigator.clipboard.readText())).toBe(discord);
});

test("sin Discord, Editar perfil ofrece vincularlo", async ({ newPlayer }) => {
  const { page, username } = await newPlayer();
  await page.goto("/perfil");
  const links = page.getByRole("region", { name: "Redes" });
  await expect(links.getByText("Discord sin vincular")).toBeVisible();
  await expect(links.getByRole("button", { name: "Vincular Discord" })).toBeVisible();
  await page.goto(`/jugadores/${username}`);
  await expect(page.getByRole("button", { name: /Copiar el Discord/ })).toHaveCount(0);
});
