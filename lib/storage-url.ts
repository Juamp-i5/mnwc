// Direcciones públicas de Storage sin pedirlas a la base: los buckets de
// logos y fotos son públicos y la dirección siempre tiene la misma forma.
import { AVATAR_BUCKET } from "@/lib/profile/avatar";
import { LOGO_BUCKET } from "@/lib/teams/logo";

function publicUrl(bucket: string, path: string | null | undefined): string | null {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
}

export function logoUrl(path: string | null | undefined): string | null {
  return publicUrl(LOGO_BUCKET, path);
}

export function avatarUrl(path: string | null | undefined): string | null {
  return publicUrl(AVATAR_BUCKET, path);
}
