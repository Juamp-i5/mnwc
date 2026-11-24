import {
  GAME_ROLES,
  MEMBER_TYPES,
  type GameRole,
  type MemberType,
} from "@/lib/teams/schemas";

export function formatMembership(type: MemberType, role: GameRole | null) {
  return [MEMBER_TYPES[type], role && GAME_ROLES[role]]
    .filter(Boolean)
    .join(" · ");
}
