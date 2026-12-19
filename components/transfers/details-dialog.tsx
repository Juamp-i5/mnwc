"use client";

import { RoleIcon, RoleLabel } from "@/components/role-icon";
import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { loadPlayerDetails, loadTeamDetails } from "@/app/fichajes/details";
import { Avatar } from "@/components/avatar";
import { Flag } from "@/components/flag";
import { MediaBone, TextLines } from "@/components/page-skeletons";
import { RankLabel } from "@/components/rank-label";
import { SocialLinkList } from "@/components/social-links";
import { TeamBadge } from "@/components/team-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { type PlayerDetails, type TeamDetails } from "@/lib/transfers/details";

type Target = { kind: "equipo"; slug: string } | { kind: "jugador"; username: string };
type Loaded = { kind: "equipo"; details: TeamDetails } | { kind: "jugador"; details: PlayerDetails };

/** Una fila de datos: qué es y su valor; nada si no hay valor. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{children}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function TeamView({ team }: { team: TeamDetails }) {
  return (
    <div className="grid gap-5">
      <div className="flex items-center gap-3">
        <TeamBadge name={team.name} logoUrl={team.logoUrl} size={56} />
        <div className="grid min-w-0 gap-1">
          <p className="break-words text-lg font-bold">
            {team.name}
            {team.tag && <span className="ml-2 text-sm font-semibold text-muted-foreground">{team.tag}</span>}
          </p>
          {team.isDissolved ? (
            <p className="text-sm text-muted-foreground">Equipo disuelto</p>
          ) : (
            <SocialLinkList links={team.links} />
          )}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3">
        <Fact label="Servidores">{team.servers}</Fact>
        <Fact label="Enfoque">{team.focus}</Fact>
        <Fact label="Rango promedio">{team.averageRank && <RankLabel rank={team.averageRank} />}</Fact>
        <Fact label="Reputación en scrims">
          {team.rating && `★ ${team.rating} (${team.reviews} ${team.reviews === 1 ? "reseña" : "reseñas"})`}
        </Fact>
      </dl>
      <Section title={`Roster (${team.roster.length})`}>
        {team.roster.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía sin jugadores.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {team.roster.map((member) => (
              <li key={member.username} className="flex items-center gap-3 px-3 py-2">
                <Avatar url={member.avatarUrl} username={member.username} size={32} className="size-8" />
                {/* El rol también va escrito debajo del nombre. */}
                <span className="flex w-5 shrink-0 justify-center text-muted-foreground">
                  {member.role && <RoleIcon role={member.role} className="size-5" />}
                </span>
                <div className="grid min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                    {member.nationality && <Flag code={member.nationality} labelled height={11} />}
                    {member.username}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {[member.membership, member.titles].filter(Boolean).join(" · ")}
                  </span>
                </div>
                {member.rank && (
                  <span className="shrink-0 text-xs">
                    <RankLabel rank={member.rank} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function PlayerView({ player }: { player: PlayerDetails }) {
  return (
    <div className="grid gap-5">
      <div className="flex items-center gap-3">
        <Avatar url={player.avatarUrl} username={player.username} size={56} className="size-14 text-2xl" />
        <div className="grid min-w-0 gap-1">
          <p className="break-words text-lg font-bold">{player.username}</p>
          <SocialLinkList links={player.links} discord={player.discord} />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3">
        <Fact label="País">
          {player.nationality && (
            <span className="flex items-center gap-1.5">
              <Flag code={player.nationality} height={12} />
              {player.country}
            </span>
          )}
        </Fact>
        <Fact label="Servidor principal">{player.server}</Fact>
        <Fact label="Idiomas">{player.languages}</Fact>
        <Fact label="Disponibilidad">{player.availability.join(", ")}</Fact>
        <Fact label="Roles">
          {player.roles.length > 0 && (
            <span className="flex flex-wrap gap-x-2.5 gap-y-1">
              {player.roles.map(({ role, name }) => (
                <RoleLabel key={role} role={role}>
                  {name}
                </RoleLabel>
              ))}
            </span>
          )}
        </Fact>
        <Fact label="Equipo">
          {player.team &&
            `${player.team.name} · ${player.team.membership}${player.otherTeams > 0 ? ` (+${player.otherTeams})` : ""}`}
        </Fact>
      </dl>
      <Section title="Cuentas de Riot">
        {player.accounts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin cuenta de Riot vinculada.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {player.accounts.map((account) => (
              <li key={account.server} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 truncate">
                  <span className="font-semibold">{account.riotId}</span>
                  <span className="text-muted-foreground"> · {account.server}</span>
                </span>
                <span className="shrink-0 text-xs">
                  <RankLabel rank={account.rank} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {player.podiums.length > 0 && (
        <Section title="Podios">
          <ul className="grid gap-1.5 text-sm">
            {player.podiums.map((podium) => (
              <li key={podium.slug} className="flex items-center gap-2">
                <span
                  className={
                    podium.place === 1
                      ? "rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground"
                      : "rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold"
                  }
                >
                  {podium.label}
                </span>
                <span className="truncate">{podium.tournament}</span>
              </li>
            ))}
          </ul>
          {player.morePodiums > 0 && (
            <p className="text-xs text-muted-foreground">Y {player.morePodiums} más en su perfil.</p>
          )}
        </Section>
      )}
    </div>
  );
}

/** Con la forma de lo que llega: encabezado, recuadro de datos y una lista. */
function DetailsSkeleton() {
  return (
    <div aria-hidden className="grid gap-5">
      <div className="flex items-center gap-3">
        <MediaBone className="size-14" />
        <div className="grid flex-1 gap-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="grid gap-1.5">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-2">
        <Skeleton className="h-3.5 w-24" />
        <div className="divide-y rounded-lg border">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-2">
              <MediaBone className="size-8" />
              <div className="grid flex-1 gap-1">
                <TextLines count={1} offset={i} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * «Ver detalles» de un equipo o un jugador en fichajes: un modal con lo más
 * importante, que se carga al abrirlo la primera vez.
 */
export function DetailsDialog({
  target,
  name,
  variant = "default",
}: {
  target: Target;
  /** Para el título y la etiqueta del botón. */
  name: string;
  variant?: "default" | "outline";
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function load() {
    setError(null);
    startTransition(async () => {
      if (target.kind === "equipo") {
        const result = await loadTeamDetails(target.slug);
        if ("error" in result) setError(result.error);
        else setLoaded({ kind: "equipo", details: result.details });
      } else {
        const result = await loadPlayerDetails(target.username);
        if ("error" in result) setError(result.error);
        else setLoaded({ kind: "jugador", details: result.details });
      }
    });
  }

  const href = target.kind === "equipo" ? `/equipos/${target.slug}` : `/jugadores/${target.username}`;

  return (
    <>
      <Button
        type="button"
        variant={variant}
        aria-label={`Ver detalles de ${name}`}
        aria-haspopup="dialog"
        onClick={() => {
          dialogRef.current?.showModal();
          if (!loaded && !pending) load();
        }}
      >
        Ver detalles
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-titulo`}
        // Un clic fuera del recuadro (en el fondo) lo cierra.
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border bg-background p-0 text-foreground backdrop:bg-black/60"
      >
        <div className="grid gap-5 p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={`${id}-titulo`} className="text-base font-semibold">
              {target.kind === "equipo" ? "Detalles del equipo" : "Detalles del jugador"}
            </h2>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="-mr-2 -mt-1"
              onClick={() => dialogRef.current?.close()}
            >
              Cerrar
            </Button>
          </div>
          <div aria-busy={pending}>
            {error ? (
              <div className="grid justify-items-start gap-3">
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
                <Button type="button" size="sm" variant="outline" onClick={load} disabled={pending}>
                  Reintentar
                </Button>
              </div>
            ) : loaded?.kind === "equipo" ? (
              <TeamView team={loaded.details} />
            ) : loaded?.kind === "jugador" ? (
              <PlayerView player={loaded.details} />
            ) : (
              <>
                <span className="sr-only">Cargando…</span>
                <DetailsSkeleton />
              </>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
            <Button asChild variant="outline">
              <Link href={href}>
                {target.kind === "equipo" ? "Ver página del equipo" : "Ver perfil completo"}
              </Link>
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
