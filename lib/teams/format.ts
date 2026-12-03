import {
  GAME_ROLES,
  ROSTER_TYPES,
  type GameRole,
  type RosterType,
} from "@/lib/teams/schemas";

export function formatMembership(type: RosterType, role: GameRole | null) {
  return [ROSTER_TYPES[type], role && GAME_ROLES[role]]
    .filter(Boolean)
    .join(" · ");
}
