import Link from "next/link";
import { ProviderButtons } from "@/components/provider-buttons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { getMyTeams } from "@/lib/teams/queries";
import { home } from "@/lib/site-content";

/** Al lado del torneo: entrar, o qué sigue si ya entraste. */
export async function WelcomePanel() {
  const session = await getSession();
  // Si no se pueden leer sus equipos, el inicio sigue: lleva a Mis equipos.
  let teams: Awaited<ReturnType<typeof getMyTeams>> | null = null;
  if (session?.profile) {
    try {
      teams = await getMyTeams(session.userId);
    } catch {
      teams = null;
    }
  }
  const hasNoTeam = teams?.length === 0;
  // Con un solo equipo, el botón lleva directo a él.
  const myTeamHref = teams?.length === 1 ? `/equipos/${teams[0].team.slug}` : "/equipos";

  return (
    <Card className="grid content-start gap-4 p-6">
      <h2 className="text-base font-semibold">
        {!session
          ? home.counter.guest
          : session.profile && hasNoTeam
            ? home.counter.noTeam
            : home.counter.member}
      </h2>
      {session ? (
        <div className="grid gap-2">
          {session.profile && hasNoTeam ? (
            <>
              <Button asChild>
                <Link href="/equipos/crear">Crear equipo</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/fichajes">Buscar equipo en Fichajes</Link>
              </Button>
            </>
          ) : session.profile ? (
            <>
              <Button asChild>
                <Link href={myTeamHref}>{teams?.length === 1 ? "Ir a mi equipo" : "Ir a mis equipos"}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/scrims/crear">Publicar una scrim</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/fichajes?ver=jugadores">Buscar jugadores</Link>
              </Button>
            </>
          ) : (
            <Button asChild>
              <Link href="/perfil/crear">Completa tu perfil</Link>
            </Button>
          )}
        </div>
      ) : (
        <ProviderButtons variant="outline" />
      )}
      <ol className="mt-2 grid gap-3 border-t pt-4 text-sm">
        {home.rules.steps.map((step, index) => (
          <li key={step.title} className="grid grid-cols-[1.5rem_1fr] gap-2">
            <span className="grid size-6 place-items-center rounded-full bg-secondary text-xs font-semibold">
              {index + 1}
            </span>
            <span>
              <span className="font-semibold">{step.title}.</span>{" "}
              <span className="text-muted-foreground">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
