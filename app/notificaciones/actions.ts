"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import {
  NOTIFICATION_TYPES,
  notificationHref,
} from "@/lib/notifications/describe";
import { SLUG_PATTERN } from "@/lib/slug";
import { createClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/teams/schemas";

export type NotificationsState = { error?: string };

const openSchema = z.object({
  notificacion_id: idSchema,
  tipo: z.enum(NOTIFICATION_TYPES),
  slug: z.string().regex(SLUG_PATTERN).optional(),
});

/** La marca como leída y lleva a donde se atiende. */
export async function openNotification(formData: FormData) {
  await requireProfile();
  const parsed = openSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/notificaciones");

  const { notificacion_id, tipo, slug } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("marcar_notificacion_leida", {
    p_notificacion_id: notificacion_id,
  });
  // Que no se marque no debe impedir atenderla.
  if (error) console.error(`Notificación leída: ${error.code}`);

  revalidatePath("/", "layout");
  redirect(notificationHref(tipo, slug));
}

export async function markAllRead(
  _state: NotificationsState,
  formData: FormData,
): Promise<NotificationsState> {
  await requireProfile();
  const lastId = idSchema.safeParse(formData.get("hasta_id"));
  if (!lastId.success) return { error: "La notificación no es válida." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("marcar_notificaciones_leidas", {
    p_hasta_id: lastId.data,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}
