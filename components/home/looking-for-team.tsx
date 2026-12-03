import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { RoleIcon } from "@/components/role-icon";
import { SectionHeading } from "@/components/section-heading";
import { getPlayerListings } from "@/lib/transfers/queries";
import { TRANSFER_ROLES } from "@/lib/transfers/options";
import { RankLabel } from "@/components/rank-label";

const SHOWN = 4;

/** Las fichas más recientes de jugadores que buscan equipo; nada si no hay. */
export async function LookingForTeam() {
  let players;
  try {
    players = (await getPlayerListings()).slice(0, SHOWN);
  } catch {
    return null;
  }
  if (players.length === 0) return null;

  return (
    <section aria-labelledby="buscan-equipo" className="grid gap-4">
      <SectionHeading
        id="buscan-equipo"
        title="Jugadores buscando equipo"
        link={{ href: "/fichajes", label: "Ir a fichajes" }}
      />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {players.map((player) => {
          const best = player.accounts[0];
          return (
            <li key={player.userId}>
              <Link
                href={`/jugadores/${player.username}`}
                className="grid h-full gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-accent/40"
              >
                <span className="flex items-center gap-3">
                  <Avatar url={player.avatarUrl} username={player.username} size={40} className="size-10" />
                  <span className="grid min-w-0">
                    <span className="truncate font-semibold">{player.username}</span>
                    {best && (
                      <span className="truncate text-sm text-muted-foreground">
                        {best.server} · <RankLabel rank={best.rank} />
                      </span>
                    )}
                  </span>
                </span>
                <span className="flex flex-wrap gap-1.5">
                  {player.roles.map((role, index) => (
                    <span
                      key={role}
                      className={
                        index === 0
                          ? "flex items-center gap-1.5 rounded-md bg-secondary py-1 pl-1.5 pr-2.5 text-sm"
                          : "flex items-center gap-1.5 py-1 pl-1.5 pr-2.5 text-sm text-muted-foreground"
                      }
                    >
                      <RoleIcon role={role} />
                      {TRANSFER_ROLES[role]}
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
