import { randomUUID } from "node:crypto";
import { expect, test, uniqueName } from "./fixtures";
import { addMember } from "./registrations";
import { createTeam, openEdit } from "./teams";
import { addSocial } from "./social";
import { pick, unpick } from "./pick";

// Un tag que no choque con el de otra prueba en paralelo.
function uniqueTag() {
  return randomUUID().replace(/\D/g, "").slice(0, 3).padStart(3, "7");
}

test("el capitán pone tag, enfoque y redes, y todos los ven", async ({
  newPlayer,
  page: visitor,
}) => {
  const captain = await newPlayer();
  const team = await createTeam(captain.page);
  await openEdit(captain.page);
  const tag = `L${uniqueTag()}`;
  const details = captain.page.getByRole("region", { name: "Datos del equipo" });

  await details.getByLabel("Tag", { exact: true }).fill(tag.toLowerCase());
  await details.getByLabel("Enfoque").selectOption("academia");
  await pick(details, "Servidores", "EUW");
  await unpick(details, "LAN");
  await (await addSocial(details, "Twitch")).fill("@lobos_lan");
  await details.getByRole("button", { name: "Guardar datos" }).click();
  await expect(details.getByText("Datos guardados.")).toBeVisible();
  await expect(details.getByLabel("Tag", { exact: true })).toHaveValue(tag);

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
  const otherDetails = other.page.getByRole("region", { name: "Datos del equipo" });
  await otherDetails.getByLabel("Tag", { exact: true }).fill(tag);
  await otherDetails.getByRole("button", { name: "Guardar datos" }).click();
  await expect(
    otherDetails.getByText("Ese tag ya lo usa otro equipo."),
  ).toBeVisible();
  await expect(otherDetails.getByLabel("Tag", { exact: true })).toHaveValue(tag);

  await otherDetails.getByLabel("Tag", { exact: true }).fill("L");
  await otherDetails.getByRole("button", { name: "Guardar datos" }).click();
  await expect(
    otherDetails.getByText("El tag tiene de 2 a 4 letras o números."),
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
  const section = captain.page.getByRole("region", { name: "Nombre del equipo" });

  // No repite el de otro equipo.
  await section.getByLabel("Nombre").fill(other.name.toUpperCase());
  await section.getByRole("button", { name: "Guardar nombre" }).click();
  await expect(section.getByText("Ya existe un equipo con ese nombre.")).toBeVisible();

  const name = uniqueName("Renombrado ");
  await section.getByLabel("Nombre").fill(`  ${name} `);
  await section.getByRole("button", { name: "Guardar nombre" }).click();
  await expect(section.getByText("Nombre guardado.")).toBeVisible();
  await expect(section.getByLabel("Nombre")).toHaveValue(name);
  await expect(captain.page.getByRole("heading", { level: 1, name: `Editar ${name}` })).toBeVisible();

  await visitor.goto(team.path);
  await expect(visitor.getByRole("heading", { level: 1, name })).toBeVisible();
});
