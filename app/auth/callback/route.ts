import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import { logAuthFailure } from "@/lib/auth/log";
import { getSafeRedirectPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const next = getSafeRedirectPath(searchParams.get("next"), origin, "/perfil");

  if (searchParams.get("error") === "access_denied") {
    redirect("/auth/error?motivo=acceso_denegado");
  }

  const code = searchParams.get("code");
  if (!code) {
    logAuthFailure("proveedor", {
      code: searchParams.get("error_code") ?? searchParams.get("error"),
      message: searchParams.get("error_description"),
    });
    redirect("/auth/error");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    logAuthFailure("canje", error);
    redirect("/auth/error");
  }

  const { data: profile } = await supabase
    .from("perfiles")
    .select("id")
    .eq("id", data.user.id)
    .maybeSingle();

  redirect(profile ? next : `/perfil/crear?${new URLSearchParams({ next })}`);
}
