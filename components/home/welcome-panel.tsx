import Link from "next/link";
import { ProviderButtons } from "@/components/provider-buttons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { home } from "@/lib/site-content";

/** Al lado del torneo: entrar, o qué sigue si ya entraste. */
export async function WelcomePanel() {
  const session = await getSession();

  return (
    <Card className="grid content-start gap-4 p-6">
      <h2 className="text-base font-semibold">
        {session ? home.counter.member : home.counter.guest}
      </h2>
      {session ? (
        <div className="grid gap-2">
          {session.profile ? (
            <>
              <Button asChild>
                <Link href="/equipos/crear">Arma tu equipo</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/scrims/crear">Publicar una scrim</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/fichajes">Buscar jugadores</Link>
              </Button>
            </>
          ) : (
            <Button asChild>
              <Link href="/perfil/crear">Completa tu perfil</Link>
            </Button>
          )}
        </div>
      ) : (
        <ProviderButtons variant="outline" next="/perfil" />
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
