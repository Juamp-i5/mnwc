import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { describePlacement } from "@/lib/profile/achievements";
import { getPublicProfile } from "@/lib/profile/queries";

type Params = Promise<{ usuario: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const profile = await getPublicProfile((await params).usuario);
  if (!profile) return { title: "Jugador no encontrado" };
  return {
    title: profile.username,
    description: `Equipos y podios de ${profile.username} en Mythical Northwest Carnaval.`,
  };
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid content-start gap-3">
      <h2 id={id} className="font-display text-xl uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}

async function ProfileContent({ params }: { params: Params }) {
  const { usuario } = await params;
  const profile = await getPublicProfile(usuario);
  if (!profile) notFound();
  // Una sola dirección por jugador, con sus mayúsculas.
  if (profile.username !== usuario) {
    redirect(`/jugadores/${profile.username}`);
  }

  const { username, riot, links, teams, achievements } = profile;

  return (
    <>
      <header className="grid gap-2 border-b pb-8">
        {/* Archivo y no Bungee: Bungee solo tiene mayúsculas y el nombre se escribe tal cual. */}
        <h1 className="text-4xl font-black leading-[1.1] tracking-tight [font-stretch:112%] [overflow-wrap:anywhere] sm:text-5xl">
          {username}
        </h1>
        <p className="text-lg text-muted-foreground">
          {riot ? (
            <>
              <span className="font-semibold text-foreground">
                {riot.riotId}
              </span>{" "}
              · {riot.rank}
            </>
          ) : (
            "Sin cuenta de Riot vinculada"
          )}
        </p>
        {links.length > 0 && (
          <ul aria-label="Redes" className="flex flex-wrap gap-x-5 gap-y-2 pt-2">
            {links.map(({ network, label, handle, url }) => (
              <li key={network}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex min-h-11 items-center gap-1.5 font-semibold underline decoration-feria-bermellon decoration-2 hover:decoration-current"
                >
                  {label}
                  <span className="font-normal text-muted-foreground">
                    {handle}
                  </span>
                  <ExternalLink aria-hidden className="size-3.5" />
                  <span className="sr-only">(se abre en otra pestaña)</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </header>

      <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12">
        <Section id="podios" title="Podios">
          {achievements.length === 0 ? (
            <Empty>Todavía sin podios en torneos terminados.</Empty>
          ) : (
            <ol className="grid gap-3">
              {achievements.map(({ place, tournament, slug, team }) => (
                <li key={slug} className="flex items-center gap-4">
                  <span
                    aria-hidden
                    className={
                      place === 1
                        ? "grid size-11 shrink-0 place-items-center rounded-full bg-feria-bermellon font-display text-xl text-feria-lona"
                        : "grid size-11 shrink-0 place-items-center rounded-full border-2 border-current font-display text-xl"
                    }
                  >
                    {place}
                  </span>
                  <span className="grid min-w-0">
                    <span className="font-semibold">
                      {describePlacement(place)} ·{" "}
                      <Link
                        href={`/torneos/${slug}`}
                        className="underline decoration-feria-bermellon decoration-2 [overflow-wrap:anywhere] hover:decoration-current"
                      >
                        {tournament}
                      </Link>
                    </span>
                    {team && (
                      <span className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                        con {team.nombre}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Section>

        <Section id="equipos" title="Equipos">
          {teams.length === 0 ? (
            <Empty>No está en ningún equipo.</Empty>
          ) : (
            <ul className="divide-y rounded border">
              {teams.map(({ name, slug, isCaptain, membership }) => (
                <li key={slug}>
                  <Link
                    href={`/equipos/${slug}`}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4 hover:bg-muted"
                  >
                    <span className="font-semibold [overflow-wrap:anywhere]">
                      {name}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {isCaptain ? `Capitán · ${membership}` : membership}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}

export default function PlayerPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-4xl gap-10 px-5 py-12">
        <Suspense fallback={<p>Cargando…</p>}>
          <ProfileContent params={params} />
        </Suspense>
      </main>
    </>
  );
}
