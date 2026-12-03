import type { Metadata } from "next";
import { Suspense } from "react";
import { FormPage } from "@/components/form-page";
import { SiteHeader } from "@/components/site-header";
import { ListingForm } from "@/components/transfers/listing-form";
import { requireProfile } from "@/lib/auth/session";
import { getServers } from "@/lib/servers";
import { getMyListing } from "@/lib/transfers/queries";

export const metadata: Metadata = { title: "Publicar mi ficha" };

async function Listing() {
  const { userId } = await requireProfile();
  const [listing, servers] = await Promise.all([getMyListing(userId), getServers()]);
  return <ListingForm listing={listing} servers={servers} />;
}

export default function ListingPage() {
  return (
    <>
      <SiteHeader />
      <FormPage
        title="Publicar mi ficha"
        description="Si buscas equipo: tu ficha aparece en Fichajes › Jugadores para que los equipos te inviten."
        back={{ href: "/fichajes?ver=jugadores", label: "Jugadores" }}
      >
        <Suspense fallback={<p className="py-8">Cargando…</p>}>
          <Listing />
        </Suspense>
      </FormPage>
    </>
  );
}
