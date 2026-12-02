import { randomUUID } from "node:crypto";
import { expect, test, text } from "./fixtures";
import { addMember } from "./registrations";
import { createTeam } from "./teams";
import { addSocial } from "./social";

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
  const tag = `L${uniqueTag()}`;
  const details = captain.page.getByRole("region", { name: "Datos del equipo" });

  await details.getByLabel("Tag", { exact: true }).fill(tag.toLowerCase());
  await details.getByLabel("Enfoque").selectOption("academia");
  await details.getByRole("checkbox", { name: /^EUW/ }).check();
  await details.getByRole("checkbox", { name: /^LAN/ }).uncheck();
  await (await addSocial(details, "Twitch")).fill("@lobos_lan");
  await details.getByRole("button", { name: "Guardar datos" }).click();
  await expect(details.getByText("Datos guardados.")).toBeVisible();
  await expect(details.getByLabel("Tag", { exact: true })).toHaveValue(tag);

  await visitor.goto(team.path);
  await expect(
    visitor.getByRole("heading", { level: 1, name: `Tag ${tag} ${team.name}` }),
  ).toBeVisible();
  await expect(text(visitor, "Servidor EUW · Academia")).toBeVisible();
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
