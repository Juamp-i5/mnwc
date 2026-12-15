"use server";

// Lecturas para «Ver detalles» en fichajes. Solo datos públicos: las mismas
// consultas de las páginas de equipo y jugador, con la RLS de quien pregunta.

import { z } from "zod";
import { USERNAME_PATTERN } from "@/lib/profile/username";
import { getPublicProfile } from "@/lib/profile/queries";
import { SLUG_PATTERN } from "@/lib/slug";
import { getTeam } from "@/lib/teams/queries";
import { getTeamSummaries } from "@/lib/teams/summary";
import {
  toPlayerDetails,
  toTeamDetails,
  type PlayerDetails,
  type TeamDetails,
} from "@/lib/transfers/details";

type Result<T> = { details: T } | { error: string };

const FAILED = "No se pudieron cargar los detalles. Vuelve a intentarlo.";

const slugSchema = z.string().max(100).regex(SLUG_PATTERN);
const usernameSchema = z.string().regex(USERNAME_PATTERN);

export async function loadTeamDetails(slug: unknown): Promise<Result<TeamDetails>> {
  const parsed = slugSchema.safeParse(slug);
  if (!parsed.success) return { error: "Ese equipo no existe." };
  try {
    const team = await getTeam(parsed.data);
    if (!team) return { error: "Ese equipo ya no existe." };
    const summaries = await getTeamSummaries([{ id: team.id }]);
    return { details: toTeamDetails(team, summaries.get(team.id)) };
  } catch {
    return { error: FAILED };
  }
}

export async function loadPlayerDetails(username: unknown): Promise<Result<PlayerDetails>> {
  const parsed = usernameSchema.safeParse(username);
  if (!parsed.success) return { error: "Ese jugador no existe." };
  try {
    const profile = await getPublicProfile(parsed.data);
    if (!profile) return { error: "Ese jugador ya no está en MNWC." };
    return { details: toPlayerDetails(profile) };
  } catch {
    return { error: FAILED };
  }
}
