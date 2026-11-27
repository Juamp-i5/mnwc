"use server";

import { revalidatePath } from "next/cache";
import { isAdmin, requireProfile } from "@/lib/auth/session";
import { databaseErrorMessage } from "@/lib/database-errors";
import { type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { isProofPath } from "@/lib/tournaments/prize";
import {
  prizeIdSchema,
  prizePaidSchema,
  prizeVoidSchema,
} from "@/lib/tournaments/schemas";

// Solo admins; la base lo vuelve a comprobar y audita cada acción [S24].

const INVALID: FormState = { error: "Los datos no son válidos." };
const FORBIDDEN: FormState = { error: "No tienes permiso para hacer esto." };

async function canManage() {
  await requireProfile();
  return isAdmin();
}

/** El comprobante ya se subió desde el navegador a comprobantes/<pago>/. */
export async function markPrizePaid(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = prizePaidSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { pago_id, comprobante_ruta } = parsed.data;
  if (!isProofPath(pago_id, comprobante_ruta)) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("marcar_premio_pagado", {
    p_pago_id: pago_id,
    p_comprobante_ruta: comprobante_ruta,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function verifyPrize(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = prizeIdSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("verificar_premio", { p_pago_id: parsed.data.pago_id });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}

export async function voidPrize(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await canManage())) return FORBIDDEN;
  const parsed = prizeVoidSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("anular_premio", {
    p_pago_id: parsed.data.pago_id,
    p_motivo: parsed.data.motivo,
  });
  if (error) return { error: databaseErrorMessage(error) };

  revalidatePath("/", "layout");
  return {};
}
