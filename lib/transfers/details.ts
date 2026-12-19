// Lo más importante de un equipo o de un jugador para «Ver detalles» en
// fichajes. Funciones puras: reciben lo que leen getTeam y getPublicProfile.

import { countryName, languageName } from "@/lib/profile/details";
import { describePlacement } from "@/lib/profile/achievements";
import { mainTeam } from "@/lib/profile/banner";
import { type SocialLinks } from "@/lib/profile/social-networks";
import { TEAM_FOCUS, type TeamFocus } from "@/lib/teams/details";
import { formatMembership } from "@/lib/teams/format";
import { describeTitles, type Position } from "@/lib/teams/positions";
import { GAME_ROLES, ROSTER_TYPES, type GameRole, type RosterType } from "@/lib/teams/schemas";
import type { TeamSummary } from "@/lib/teams/summary";
import {
  AVAILABILITY,
  TRANSFER_ROLES,
  type Availability,
  type TransferRole,
} from "@/lib/transfers/options";

/** Cuántos podios se muestran; los demás, en el perfil completo. */
export const SHOWN_PODIUMS = 3;

type Member = {
  username: string;
  avatarUrl: string | null;
  nationality: string | null;
  rank: string | null;
  type: RosterType;
  role: GameRole | null;
  position: Position | null;
  isCaptain: boolean;
};

export type TeamInput = {
  name: string;
  tag: string | null;
  logoUrl: string | null;
  servers: string[];
  focus: TeamFocus;
  isDissolved: boolean;
  links: SocialLinks;
  members: Member[];
};

export type PlayerInput = {
  username: string;
  avatarUrl: string | null;
  nationality: string | null;
  server: string | null;
  languages: string[];
  availability: Availability[];
  roles: TransferRole[];
  accounts: { riotId: string; server: string; rank: string }[];
  links: SocialLinks;
  discord: string | null;
  teams: { name: string; slug: string; logoUrl: string | null; type: RosterType; membership: string }[];
  /** Ya ordenados: el mejor lugar primero. */
  achievements: { place: number; tournament: string; slug: string }[];
};

const TYPE_ORDER = Object.keys(ROSTER_TYPES) as RosterType[];
const ROLE_ORDER = Object.keys(GAME_ROLES) as GameRole[];

/** Titulares por rol (top a support), luego suplentes, staff y sin asignar. */
export function sortRoster<T extends Pick<Member, "type" | "role" | "username">>(members: T[]): T[] {
  const role = (value: GameRole | null) =>
    value === null ? ROLE_ORDER.length : ROLE_ORDER.indexOf(value);
  return [...members].sort(
    (a, b) =>
      TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
      role(a.role) - role(b.role) ||
      a.username.localeCompare(b.username, "es"),
  );
}

export function toTeamDetails(team: TeamInput, summary: TeamSummary | undefined) {
  return {
    name: team.name,
    tag: team.tag,
    logoUrl: team.logoUrl,
    servers: team.servers.join(", "),
    focus: TEAM_FOCUS[team.focus],
    isDissolved: team.isDissolved,
    links: team.links,
    rating: summary?.rating == null ? null : summary.rating.toFixed(1),
    reviews: summary?.reviews ?? 0,
    averageRank: summary?.averageRank?.name ?? null,
    roster: sortRoster(team.members).map((member) => ({
      username: member.username,
      avatarUrl: member.avatarUrl,
      nationality: member.nationality,
      rank: member.rank,
      role: member.role,
      membership: formatMembership(member.type, member.role),
      titles: describeTitles(member),
    })),
  };
}

export type TeamDetails = ReturnType<typeof toTeamDetails>;

export function toPlayerDetails(player: PlayerInput) {
  const team = mainTeam(player.teams);
  return {
    username: player.username,
    avatarUrl: player.avatarUrl,
    nationality: player.nationality,
    country: player.nationality ? countryName(player.nationality) : null,
    server: player.server,
    languages: player.languages.map(languageName).join(", "),
    availability: player.availability.map((slot) => AVAILABILITY[slot]),
    roles: player.roles.map((role) => ({ role, name: TRANSFER_ROLES[role] })),
    accounts: player.accounts,
    links: player.links,
    discord: player.discord,
    team,
    otherTeams: player.teams.length - (team ? 1 : 0),
    podiums: player.achievements.slice(0, SHOWN_PODIUMS).map((podium) => ({
      ...podium,
      label: describePlacement(podium.place),
    })),
    morePodiums: Math.max(0, player.achievements.length - SHOWN_PODIUMS),
  };
}

export type PlayerDetails = ReturnType<typeof toPlayerDetails>;
