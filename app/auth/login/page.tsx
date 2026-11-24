import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CenteredCard } from "@/components/centered-card";
import { ProviderButtons } from "@/components/provider-buttons";
import { SiteHeader } from "@/components/site-header";
import { getSession } from "@/lib/auth/session";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { site } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Entrar",
  description: `Entra a ${site.name} con Discord o Google.`,
};

async function LoginOptions({ searchParams }: { searchParams: SearchParams }) {
  if (await getSession()) redirect("/perfil");
  return <ProviderButtons next={firstParam((await searchParams).next)} />;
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
