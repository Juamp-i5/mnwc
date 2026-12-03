import { z } from "zod";
import {
  MAX_SOCIAL_LINKS,
  SOCIAL_NETWORK_KEYS,
  SOCIAL_NETWORKS,
  type SocialLinks,
  type SocialNetwork,
} from "@/lib/profile/social-networks";

export * from "@/lib/profile/social-networks";

// Debe coincidir con redes_perfiles_usuario_ck y redes_equipos_usuario_ck.
function handleSchema(label: string) {
  return z
    .string()
    .trim()
    .transform((value) => value.replace(/^@/, ""))
    .refine((value) => !/[/:]/.test(value), {
      error: `Escribe solo el usuario de ${label}, sin el enlace.`,
    })
    .refine((value) => value.length <= 40, {
      error: `El usuario de ${label} tiene hasta 40 caracteres.`,
    })
    .refine((value) => /^[A-Za-z0-9_.-]*$/.test(value), {
      error: `El usuario de ${label} solo lleva letras, números, punto, guion y guion bajo.`,
    });
}

const linksSchema = z.object(
  Object.fromEntries(
    SOCIAL_NETWORK_KEYS.map((network) => [
      network,
      handleSchema(SOCIAL_NETWORKS[network].label),
    ]),
  ) as Record<SocialNetwork, ReturnType<typeof handleSchema>>,
);

/** Una red vacía se quita al guardar. */
export function parseSocialLinks(
  formData: FormData,
): { data: SocialLinks; error?: never } | { error: string; data?: never } {
  const raw = Object.fromEntries(
    SOCIAL_NETWORK_KEYS.map((network) => {
      const value = formData.get(network);
      return [network, typeof value === "string" ? value : ""];
    }),
  );
  const result = linksSchema.safeParse(raw);
  if (!result.success) return { error: result.error.issues[0].message };
  const filled = Object.values(result.data).filter(Boolean).length;
  if (filled > MAX_SOCIAL_LINKS) {
    return { error: `Puedes mostrar hasta ${MAX_SOCIAL_LINKS} redes.` };
  }
  return { data: result.data };
}

