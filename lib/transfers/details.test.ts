import { describe, expect, it } from "vitest";
import {
  sortRoster,
  toPlayerDetails,
  toTeamDetails,
  type PlayerInput,
  type TeamInput,
} from "@/lib/transfers/details";

const member = (
  username: string,
  type: TeamInput["members"][number]["type"],
  role: TeamInput["members"][number]["role"],
): TeamInput["members"][number] => ({
  username,
  avatarUrl: null,
  nationality: null,
  rank: null,
  type,
  role,
  position: null,
  isCaptain: false,
});

describe("sortRoster", () => {
  it("primero los titulares por rol, luego suplentes, staff y sin asignar", () => {
    const roster = sortRoster([
      member("staff1", "staff", "coach"),
      member("nuevo", "sin_asignar", null),
      member("sup", "suplente", "mid"),
      member("apoyo", "titular", "support"),
      member("arriba", "titular", "top"),
      member("medio", "titular", "mid"),
    ]);
    expect(roster.map(({ username }) => username)).toEqual([
      "arriba",
      "medio",
      "apoyo",
      "sup",
      "staff1",
      "nuevo",
    ]);
  });
});

const team: TeamInput = {
  name: "Lobos",
  tag: "LOB",
  logoUrl: null,
  servers: ["LAN", "NA"],
  focus: "competitivo",
  isDissolved: false,
  links: { x: "", twitch: "lobos" } as TeamInput["links"],
  members: [
    { ...member("ana", "titular", "mid"), rank: "Oro II", isCaptain: true },
    member("beto", "suplente", null),
  ],
};

describe("toTeamDetails", () => {
  it("resume el equipo con su reputación y el roster ordenado", () => {
    const details = toTeamDetails(team, {
      rating: 8.46,
      reviews: 12,
      averageRank: { id: 15, name: "Oro III" },
    });
    expect(details).toMatchObject({
      name: "Lobos",
      tag: "LOB",
      servers: "LAN, NA",
      rating: "8.5",
      reviews: 12,
      averageRank: "Oro III",
    });
    expect(details.roster).toEqual([
      expect.objectContaining({ username: "ana", membership: "Titular · Mid", titles: "Capitán", rank: "Oro II" }),
      expect.objectContaining({ username: "beto", membership: "Suplente", titles: "", rank: null }),
    ]);
  });

  it("sin reseñas ni resumen no inventa una calificación", () => {
    expect(toTeamDetails(team, undefined)).toMatchObject({
      rating: null,
      reviews: 0,
      averageRank: null,
    });
  });
});

const player: PlayerInput = {
  username: "ana",
  avatarUrl: null,
  nationality: "MX",
  server: "LAN",
  languages: ["es", "en"],
  availability: ["noche"],
  roles: ["mid", "top"],
  accounts: [{ riotId: "Ana#LAN", server: "LAN", rank: "Oro II" }],
  links: {} as PlayerInput["links"],
  discord: null,
  teams: [
    { name: "Staff FC", slug: "staff-fc", logoUrl: null, type: "staff", membership: "Staff" },
    { name: "Lobos", slug: "lobos", logoUrl: null, type: "titular", membership: "Titular · Mid" },
  ],
  achievements: [
    { place: 1, tournament: "Copa 1", slug: "copa-1" },
    { place: 2, tournament: "Copa 2", slug: "copa-2" },
    { place: 3, tournament: "Copa 3", slug: "copa-3" },
    { place: 3, tournament: "Copa 4", slug: "copa-4" },
  ],
};

describe("toPlayerDetails", () => {
  it("lleva su equipo principal, sus roles y los mejores tres podios", () => {
    const details = toPlayerDetails(player);
    expect(details.team).toMatchObject({ name: "Lobos", membership: "Titular · Mid" });
    expect(details.otherTeams).toBe(1);
    expect(details.roles).toEqual([
      { role: "mid", name: "Mid" },
      { role: "top", name: "Top" },
    ]);
    expect(details.languages).toBe("Español, Inglés");
    expect(details.country).toBe("México");
    expect(details.podiums.map(({ label }) => label)).toEqual([
      "Campeón",
      "2.º lugar",
      "3.º lugar",
    ]);
    expect(details.morePodiums).toBe(1);
  });

  it("sin equipo ni podios queda vacío, no con datos de relleno", () => {
    const details = toPlayerDetails({ ...player, teams: [], achievements: [] });
    expect(details.team).toBeNull();
    expect(details.otherTeams).toBe(0);
    expect(details.podiums).toEqual([]);
    expect(details.morePodiums).toBe(0);
  });
});
