import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Flag } from "@/components/flag";
import { LocalDate } from "@/components/local-time";
import { RankLabel } from "@/components/rank-label";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { winRate } from "@/lib/riot/ladder";
import { getLadder, LADDER_LIMIT } from "@/lib/riot/ladder-queries";
import { isServerCode } from "@/lib/riot/servers";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { getServers } from "@/lib/servers";
import { FiltersSkeleton, TableSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Ladder de SoloQ",
  description:
    "Los jugadores de Mythical Northwest Carnaval ordenados por su rango oficial de SoloQ en cada servidor.",
};

async function Ladder({ searchParams }: { searchParams: SearchParams }) {
  const requested = firstParam((await searchParams).servidor);
  const server = isServerCode(requested) ? requested : "LAN";
  const [players, servers] = await Promise.all([getLadder(server), getServers()]);

  return (
    <>
      <Form action="/soloq" aria-label="Elegir servidor" className="filtros">
        <div className="grid gap-2">
          <Label htmlFor="servidor">Servidor</Label>
          <Select id="servidor" name="servidor" defaultValue={server} className="w-64">
            {servers.map(({ code, name }) => (
              <option key={code} value={code}>
                {code} · {name}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline">
          Ver
        </Button>
      </Form>

      {players.length === 0 ? (
        <p className="text-muted-foreground">
          Todavía nadie tiene una cuenta clasificada en {server}. Vincula la tuya en{" "}
          <Link href="/perfil/riot" className="underline underline-offset-4">
            Cuentas de Riot
          </Link>
          .
        </p>
      ) : (
        // La tabla se desplaza sola en pantallas angostas.
        <div className="overflow-x-auto rounded border">
          <table className="w-full min-w-[44rem] border-collapse text-sm tabular-nums">
            <caption className="sr-only">
              Ladder de SoloQ en {server}, de mayor a menor rango
            </caption>
            <thead className="border-b bg-muted">
              <tr>
                <th scope="col" className="w-12 px-3 py-2 text-right font-semibold">
                  #
                </th>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Jugador
                </th>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Rango
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  V – D
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  % victorias
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  Actualizado
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {players.map((player) => {
                const rate = winRate(player.wins, player.losses);
                return (
                  <tr key={player.id}>
                    <td className="px-3 py-2.5 text-right text-muted-foreground">
                      {player.position}
                    </td>
                    <th scope="row" className="px-3 py-2.5 text-left font-normal">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Avatar
                          url={player.avatarUrl}
                          username={player.username}
                          size={28}
                          className="size-7 text-xs"
                        />
                        {player.nationality && (
                          <Flag code={player.nationality} labelled height={12} />
                        )}
                        <span className="grid min-w-0">
                          <Link
                            href={`/jugadores/${player.username}`}
                            className="font-semibold decoration-primary decoration-2 underline-offset-4 [overflow-wrap:anywhere] hover:underline"
                          >
                            {player.username}
                          </Link>
                          <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                            {player.riotId}
                          </span>
                        </span>
                      </span>
                    </th>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-1.5 whitespace-nowrap">
                        <RankLabel rank={player.rank} />
                        {player.points !== null && (
                          <span className="text-muted-foreground">· {player.points} LP</span>
                        )}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {player.wins !== null && player.losses !== null
                        ? `${player.wins} – ${player.losses}`
                        : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right">{rate === null ? "—" : `${rate}%`}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted-foreground">
                      {player.updatedAt ? <LocalDate iso={player.updatedAt} /> : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {players.length === LADDER_LIMIT && (
        <p className="text-sm text-muted-foreground">Se muestran los {LADDER_LIMIT} mejores.</p>
      )}
    </>
  );
}

export default function SoloQPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <div className="grid gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Ladder de SoloQ</h1>
          <p className="max-w-[65ch] text-muted-foreground">
            Los jugadores del sitio ordenados por su rango oficial de SoloQ, sin MMR
            propio. Cada quien lo actualiza desde Cuentas de Riot.
          </p>
        </div>
        <Deferred fallback={<><FiltersSkeleton fields={1} /><TableSkeleton columns={6} rows={10} media /></>}>
          <Ladder searchParams={searchParams} />
        </Deferred>
      </main>
    </>
  );
}
