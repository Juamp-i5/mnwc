"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { removePhotoSchema } from "@/lib/moderation/schemas";
import { AVATAR_BUCKET } from "@/lib/profile/avatar";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Un admin quita la foto de un jugador; queda auditado con el motivo. */
export async function removeProfilePhoto(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const parsed = removePhotoSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  // La función de la base vuelve a comprobar que sea admin.
  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc("quitar_foto_perfil", {
    p_perfil_id: parsed.data.perfil_id,
    p_motivo: parsed.data.motivo,
  });
  if (error) return { error: databaseErrorMessage(error) };

  // El archivo es de otro: solo la llave secreta lo borra. Si falla, queda
  // suelto pero ya nada lo muestra.
  const { error: removeError } = await createAdminClient()
    .storage.from(AVATAR_BUCKET)
    .remove([path]);
  if (removeError) console.error("Borrar foto moderada: falló");

  revalidatePath("/", "layout");
  return { success: "Foto quitada." };
}
