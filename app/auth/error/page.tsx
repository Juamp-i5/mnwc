import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CenteredCard } from "@/components/centered-card";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: "No se pudo entrar",
  robots: { index: false },
};

// El texto nunca sale de la URL: cualquiera podría escribir el suyo.
const MESSAGES = new Map([
  ["acceso_denegado", "Cancelaste el acceso. Puedes intentarlo de nuevo."],
  ["cuenta_eliminada", "Esta cuenta fue eliminada."],
]);
const DEFAULT_MESSAGE =
  "No se pudo iniciar sesión. Comprueba que tu cuenta de Discord o Google tenga un correo verificado e inténtalo de nuevo.";

async function ErrorMessage({ searchParams }: { searchParams: SearchParams }) {
  const reason = firstParam((await searchParams).motivo) ?? "";
  return <p>{MESSAGES.get(reason) ?? DEFAULT_MESSAGE}</p>;
}

export default function AuthErrorPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader />
      <CenteredCard title="No se pudo entrar">
        <div className="grid gap-4 text-sm">
          <Suspense>
            <ErrorMessage searchParams={searchParams} />
          </Suspense>
          <Button asChild>
            <Link href="/auth/login">Volver a intentar</Link>
          </Button>
        </div>
      </CenteredCard>
    </>
  );
}
