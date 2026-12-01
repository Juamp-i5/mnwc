import Link from "next/link";
import { ProviderButtons } from "@/components/provider-buttons";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";
import { home } from "@/lib/site-content";

async function Actions() {
  const session = await getSession();

  if (!session) {
    return (
      <>
        <p className="font-display text-xl uppercase sm:text-2xl">{home.counter.guest}</p>
        <ProviderButtons
          variant="default"
          next="/perfil"
          className="grid gap-3 sm:auto-cols-max sm:grid-flow-col"
        />
      </>
    );
  }

  return (
    <>
      <p className="font-display text-xl uppercase sm:text-2xl">{home.counter.member}</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link href="/torneos">Ver torneos</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          {session.profile ? (
            <Link href="/equipos/crear">Arma tu equipo</Link>
          ) : (
            <Link href="/perfil/crear">Completa tu perfil</Link>
          )}
        </Button>
      </div>
    </>
  );
}

/** El mostrador del puesto: aquí se entra a jugar. */
export function Counter({ children }: { children: React.ReactNode }) {
  return (
    <div className="dark mostrador text-feria-lona shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.6)]">
      <div className="mx-auto flex min-h-28 max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 pb-6 pt-8">
        {children}
      </div>
    </div>
  );
}

export { Actions as CounterActions };
