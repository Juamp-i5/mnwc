import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { isRiotEnabled } from "@/lib/riot/server";
import { SocialLinkList } from "@/components/social-links";
import { describePlacement } from "@/lib/profile/achievements";
import { countryName, languageName } from "@/lib/profile/details";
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
  const [profile, session] = await Promise.all([
    getPublicProfile(usuario),
    getSession(),
  ]);
  if (!profile) notFound();
  // Una sola dirección por jugador, con sus mayúsculas.
  if (profile.username !== usuario) {
    redirect(`/jugadores/${profile.username}`);
  }

  const {
    username,
    avatarUrl,
    nationality,
    server,
    languages,
    accounts,
    links,
    teams,
    achievements,
  } = profile;
  // Lo público del perfil; fecha de nacimiento y celular nunca salen aquí.
  const facts = [
    nationality && countryName(nationality),
    server && `Juega en ${server}`,
    languages.length > 0 && languages.map(languageName).join(", "),
  ].filter(Boolean);

  return (
    <>
      <header className="grid gap-2 border-b pb-8">
        <div className="flex items-center gap-5">
          <Avatar
            url={avatarUrl}
            username={username}
            size={96}
            className="size-20 text-4xl sm:size-24"
          />
          <div className="grid min-w-0 gap-1">
            {/* Archivo y no Bungee: Bungee solo tiene mayúsculas y el nombre se escribe tal cual. */}
            <h1 className="text-4xl font-black leading-[1.1] tracking-tight [font-stretch:112%] [overflow-wrap:anywhere] sm:text-5xl">
              {username}
            </h1>
            {facts.length > 0 && (
              <p className="text-muted-foreground">{facts.join(" · ")}</p>
            )}
          </div>
        </div>
        {accounts.length === 0 ? (
          <p className="text-lg text-muted-foreground">Sin cuenta de Riot vinculada</p>
        ) : (
          <ul aria-label="Cuentas de Riot" className="grid gap-1 text-lg text-muted-foreground">
            {accounts.map(({ id, riotId, server, rank }) => (
              <li key={id}>
                <span className="font-semibold text-foreground [overflow-wrap:anywhere]">
                  {riotId}
                </span>{" "}
                · {server} · {rank}
              </li>
            ))}
          </ul>
        )}
        <SocialLinkList links={links} />
        {session?.profile?.nombre_usuario === username && (
          <div className="flex flex-wrap gap-2 pt-2">
            <Button asChild>
              <Link href="/perfil">Editar perfil</Link>
            </Button>
            {isRiotEnabled() && (
              <Button asChild variant="outline">
                <Link href="/perfil/riot">Cuentas de Riot</Link>
              </Button>
            )}
          </div>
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
              {teams.map(({ name, slug, titles, membership }) => (
                <li key={slug}>
                  <Link
                    href={`/equipos/${slug}`}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4 hover:bg-muted"
                  >
                    <span className="font-semibold [overflow-wrap:anywhere]">
                      {name}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {[titles, membership].filter(Boolean).join(" · ")}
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
