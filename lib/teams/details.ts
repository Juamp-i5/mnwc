import { z } from "zod";
import { parseSocialLinks, type SocialLinks } from "@/lib/profile/social";
import { isServerCode, type ServerCode } from "@/lib/riot/servers";
import { idSchema } from "@/lib/teams/schemas";

/** Los de equipos_enfoque_ck. */
export const TEAM_FOCUS = {
  competitivo: "Competitivo",
  academia: "Academia",
  colegial: "Colegial",
} as const;

export type TeamFocus = keyof typeof TEAM_FOCUS;

const TAG_MESSAGE = "El tag tiene de 2 a 4 letras o números.";

const detailsSchema = z.object({
  equipo_id: idSchema.catch(0).refine((id) => id > 0, "Equipo inválido."),
  // Debe coincidir con equipos_tag_ck; vacío quita el tag.
  tag: z
    .string()
    .trim()
    .toUpperCase()
    .refine((tag) => tag === "" || /^[A-Z0-9]{2,4}$/.test(tag), TAG_MESSAGE),
  enfoque: z.enum(Object.keys(TEAM_FOCUS) as TeamFocus[], {
    error: "Elige el enfoque del equipo.",
  }),
  servidores: z
    .array(z.custom<ServerCode>(isServerCode, "Elige servidores de la lista."))
    .min(1, "Elige al menos un servidor."),
});

export function parseTeamDetails(formData: FormData):
  | {
      data: {
        teamId: number;
        tag: string;
        focus: TeamFocus;
        servers: ServerCode[];
        links: SocialLinks;
      };
      error?: never;
    }
  | { error: string; data?: never } {
  const result = detailsSchema.safeParse({
    equipo_id: formData.get("equipo_id"),
    tag: formData.get("tag") ?? "",
    enfoque: formData.get("enfoque"),
    servidores: formData.getAll("servidores"),
  });
  if (!result.success) return { error: result.error.issues[0].message };

  const links = parseSocialLinks(formData);
  if (links.error !== undefined) return { error: links.error };

  const { equipo_id, tag, enfoque, servidores } = result.data;
  return {
    data: {
      teamId: equipo_id,
      tag,
      focus: enfoque,
      servers: [...new Set(servidores)],
      links: links.data,
    },
  };
}
