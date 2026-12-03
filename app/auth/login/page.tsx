import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CenteredCard } from "@/components/centered-card";
import { EmailLogin } from "@/components/email-login";
import { ProviderButtons } from "@/components/provider-buttons";
import { SiteHeader } from "@/components/site-header";
import { getSession } from "@/lib/auth/session";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { site } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Entrar",
  description: `Entra a ${site.name} con Discord, Google o el correo de tu cuenta.`,
};

async function LoginOptions({ searchParams }: { searchParams: SearchParams }) {
  if (await getSession()) redirect("/perfil");
  const next = firstParam((await searchParams).next);
  return (
    <div className="grid gap-6">
      <ProviderButtons next={next} />
      <div className="grid gap-4 border-t pt-6">
        <h2 className="text-sm font-semibold">¿Ya tienes cuenta? Entra con tu correo</h2>
        <EmailLogin next={next} />
      </div>
    </div>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader />
      <CenteredCard
        title="Entrar"
        description="Si es tu primera vez, tu cuenta se crea al entrar."
      >
        <Suspense fallback={<p>Cargando…</p>}>
          <LoginOptions searchParams={searchParams} />
        </Suspense>
      </CenteredCard>
    </>
  );
}
