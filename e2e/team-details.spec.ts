import { expect, test, uniqueName } from "./fixtures";
import { addMember } from "./registrations";
import { createTeam, openEdit, uniqueTag } from "./teams";
import { addSocial } from "./social";
import { pick, unpick } from "./pick";
import { saveBar, saveChanges } from "./profile-edit";

test("el capitán pone tag, enfoque y redes, y todos los ven", async ({
  newPlayer,
  page: visitor,
}) => {
  const captain = await newPlayer();
  const team = await createTeam(captain.page);
  await openEdit(captain.page);
  const tag = `L${uniqueTag()}`;
  const details = captain.page.getByRole("region", { name: "Datos del equipo" });
  const identity = captain.page.getByRole("region", { name: "Logo, nombre y tag" });

  await identity.getByLabel("Tag", { exact: true }).fill(tag.toLowerCase());
  await details.getByLabel("Enfoque").selectOption("academia");
  await pick(details, "Servidores", "EUW");
  await unpick(details, "LAN");
  await (await addSocial(details, "Twitch")).fill("@lobos_lan");
  await saveChanges(captain.page);
  await expect(saveBar(captain.page).getByText("Cambios guardados.")).toBeVisible();
  await expect(identity.getByLabel("Tag", { exact: true })).toHaveValue(tag);

  await visitor.goto(team.path);
  await expect(
    visitor.getByRole("heading", { level: 1, name: `Tag ${tag} ${team.name}` }),
  ).toBeVisible();
  await expect(
    visitor.getByRole("region", { name: `Tag ${tag} ${team.name}` }),
  ).toContainText(/EUW\s*·\s*Academia/);
  await expect(visitor.getByRole("link", { name: /Twitch/ })).toHaveAttribute(
    "href",
    "https://www.twitch.tv/lobos_lan",
  );
  // Solo el capitán ve el formulario.
  await expect(
    visitor.getByRole("region", { name: "Datos del equipo" }),
  ).toHaveCount(0);

  // Otro equipo no repite el tag.
  const other = await newPlayer();
  await createTeam(other.page);
  await openEdit(other.page);
  const otherIdentity = other.page.getByRole("region", { name: "Logo, nombre y tag" });
  await otherIdentity.getByLabel("Tag", { exact: true }).fill(tag);
  await saveChanges(other.page);
  await expect(
    saveBar(other.page).getByText("Ese tag ya lo usa otro equipo."),
  ).toBeVisible();
  await expect(otherIdentity.getByLabel("Tag", { exact: true })).toHaveValue(tag);

  await otherIdentity.getByLabel("Tag", { exact: true }).fill("L");
  await saveChanges(other.page);
  await expect(
    saveBar(other.page).getByText("El tag tiene de 2 a 4 letras o números."),
  ).toBeVisible();
});

test("un miembro que no es capitán no edita los datos", async ({ newPlayer }) => {
  const captain = await newPlayer();
  const member = await newPlayer();
  const team = await createTeam(captain.page);
  await addMember(team, member.username, "suplente");

  await member.page.goto(team.path);
  await expect(member.page.getByRole("region", { name: "Roster" })).toContainText(
    member.username,
  );
  await expect(
    member.page.getByRole("region", { name: "Datos del equipo" }),
  ).toHaveCount(0);
});

test("el propietario cambia el nombre y la dirección sigue igual", async ({
  newPlayer,
  page: visitor,
}) => {
  const captain = await newPlayer();
  const team = await createTeam(captain.page);
  const other = await createTeam(captain.page);
  await captain.page.goto(`${team.path}/editar`);
  const section = captain.page.getByRole("region", { name: "Logo, nombre y tag" });
  const bar = saveBar(captain.page);

  // No repite el de otro equipo.
  await section.getByLabel("Nombre", { exact: true }).fill(other.name.toUpperCase());
  await saveChanges(captain.page);
  await expect(bar.getByText("Ya existe un equipo con ese nombre.")).toBeVisible();

  const name = uniqueName("Renombrado ");
  await section.getByLabel("Nombre", { exact: true }).fill(`  ${name} `);
  await saveChanges(captain.page);
  await expect(bar.getByText("Cambios guardados.")).toBeVisible();
  await expect(section.getByLabel("Nombre", { exact: true })).toHaveValue(name);
  await expect(captain.page.getByRole("heading", { level: 1, name: `Editar ${name}` })).toBeVisible();

  await visitor.goto(team.path);
  await expect(visitor.getByRole("heading", { level: 1, name })).toBeVisible();
});

test("en el celular, el roster se ve como tarjetas", async ({ newPlayer, page: visitor }) => {
  const captain = await newPlayer();
  const team = await createTeam(captain.page);

  await visitor.setViewportSize({ width: 390, height: 844 });
  await visitor.goto(team.path);
  const cards = visitor.getByRole("list", { name: "Miembros del roster" });
  const card = cards.getByRole("listitem").filter({ hasText: captain.username });
  // Rol, lugar y rango a la vista, sin desplazar de lado.
  await expect(card.getByRole("link", { name: captain.username })).toBeVisible();
  await expect(card).toContainText("RolMid");
  await expect(card).toContainText("LugarTitular");
  await expect(card).toContainText("Rango SoloQSin rango");
  await expect(visitor.getByRole("table")).toBeHidden();

  // En una pantalla ancha, la tabla.
  await visitor.setViewportSize({ width: 1280, height: 800 });
  await expect(visitor.getByRole("table")).toBeVisible();
  await expect(cards).toBeHidden();
});
