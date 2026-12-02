import type { Metadata } from "next";
import Image from "next/image";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { applyToDuo, withdrawApplication } from "@/app/duo/actions";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { DuoContactInfo } from "@/components/duo/duo-contact";
import { type Option } from "@/components/form-fields";
import { LinkedText } from "@/components/linked-text";
import { RoleIcon } from "@/components/role-icon";
import { FormSection } from "@/components/form-section";
import { PageHeading } from "@/components/page-heading";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getSession } from "@/lib/auth/session";
import { DUO_ROLES, type DuoRole } from "@/lib/duo/options";
import {
  APPLICATION_STATUSES,
  getDuoAds,
  getMyDuo,
  type DuoAd,
  type DuoFilters,
} from "@/lib/duo/queries";
import { formatElapsed } from "@/lib/notifications/describe";
import { isServerCode } from "@/lib/riot/servers";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { getServers } from "@/lib/servers";
import { getRanks } from "@/lib/tournaments/queries";
import { RankLabel } from "@/components/rank-label";
import { championIconUrl, championName } from "@/lib/riot/champions";
import { kdaRatio, streakLabel } from "@/lib/riot/ladder";
import { cn } from "@/lib/utils";
import { Mic } from "lucide-react";

export const metadata: Metadata = {
  title: "Buscador de duo",
  description:
    "Jugadores de League of Legends que buscan duo para SoloQ, por servidor, rol y rango.",
};

const ROLE_OPTIONS: Option[] = Object.entries(DUO_ROLES);

/** Un filtro desconocido se ignora. */
function readFilters(
  params: Record<string, string | string[] | undefined>,
): DuoFilters {
  const role = (value: string | undefined) =>
    value && Object.hasOwn(DUO_ROLES, value) ? (value as DuoRole) : undefined;
  const rank = (value: string | undefined) => {
    const id = Number(value);
    return Number.isInteger(id) && id >= 1 && id <= 31 ? id : undefined;
  };
  const server = firstParam(params.servidor);
  return {
    server: isServerCode(server) ? server : undefined,
    role: role(firstParam(params.rol)),
    wanted: role(firstParam(params.busca)),
    micOnly: firstParam(params.microfono) === "si",
    minRankId: rank(firstParam(params.rango_min)),
    maxRankId: rank(firstParam(params.rango_max)),
  };
}

function AdRow({
  ad,
  now,
  sessionUserId,
  applied,
}: {
  ad: DuoAd;
  now: Date;
  sessionUserId?: string;
  /** Su postulación a este anuncio, si ya se postuló. */
  applied?: { status: keyof typeof APPLICATION_STATUSES };
}) {
  const canApply =
    sessionUserId &&
    sessionUserId !== ad.userId &&
    (!applied || applied.status === "pendiente" || applied.status === "retirada");
  const { recent } = ad;
  const streak = streakLabel(recent.streak);
  const total = ad.wins !== null && ad.losses !== null ? ad.wins + ad.losses : 0;
  const cell = "px-3 py-3 align-middle";

  return (
    <tr>
      <th scope="row" className={cn(cell, "text-left font-normal")}>
        <span className="flex min-w-0 items-center gap-3">
          <Avatar url={ad.avatarUrl} username={ad.username} size={36} className="size-9 text-sm" />
          <span className="grid min-w-0">
            <span className="flex items-center gap-1.5">
              <Link
                href={`/jugadores/${ad.username}`}
                className="break-all font-semibold decoration-primary decoration-2 underline-offset-4 hover:underline"
              >
                {ad.username}
              </Link>
              {ad.hasMic && (
                <Mic aria-label="Con micrófono" role="img" className="size-3.5 text-muted-foreground" />
              )}
            </span>
            <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
              <span className="whitespace-nowrap">{ad.riotId}</span>
              <CopyButton value={ad.riotId} label={`Copiar el Riot ID ${ad.riotId}`} compact />
            </span>
          </span>
        </span>
      </th>
      <td className={cell}>
        <span title={DUO_ROLES[ad.role]} className="flex justify-center">
          <RoleIcon role={ad.role} className="size-5" />
          <span className="sr-only">{DUO_ROLES[ad.role]}</span>
        </span>
      </td>
      <td className={cn(cell, "whitespace-nowrap")}>
        <RankLabel rank={ad.rank} />
        <span className="block text-xs text-muted-foreground">{ad.server}</span>
      </td>
      <td className={cell}>
        <ul aria-label="Busca" className="flex justify-center gap-1.5">
          {ad.wanted.map((role) => (
            <li key={role} title={DUO_ROLES[role]}>
              <RoleIcon role={role} className="size-5 text-muted-foreground" />
              <span className="sr-only">{DUO_ROLES[role]}</span>
            </li>
          ))}
        </ul>
      </td>
      <td className={cell}>
        {recent.champions.length === 0 ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <ul aria-label="Campeones recientes" className="flex gap-2">
            {recent.champions.map(({ champion, games, wins }) => {
              const rate = Math.round((wins / games) * 100);
              return (
                <li
                  key={champion}
                  title={`${championName(champion)}: ${wins} de ${games} ganadas`}
                  className="grid justify-items-center gap-0.5"
                >
                  {/* El CDN de Riot ya sirve el tamaño justo. */}
                  <Image
                    src={championIconUrl(champion)}
                    alt=""
                    width={32}
                    height={32}
                    unoptimized
                    className="size-8 rounded-full"
                  />
                  <span className="sr-only">{championName(champion)}:</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{rate}%</span>
                </li>
              );
            })}
          </ul>
        )}
      </td>
      <td className={cell}>
        {total === 0 || ad.winRate === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className="grid gap-1">
            <span className="flex items-center gap-2">
              <span
                aria-hidden
                className="flex h-5 w-32 overflow-hidden rounded text-[11px] font-semibold tabular-nums leading-5"
              >
                <span
                  className="bg-primary pl-1.5 text-primary-foreground"
                  style={{ width: `${(ad.wins! / total) * 100}%` }}
                >
                  {ad.wins}V
                </span>
                <span
                  className="flex-1 bg-destructive pr-1.5 text-right text-destructive-foreground"
                >
                  {ad.losses}D
                </span>
              </span>
              <span className="font-semibold tabular-nums">{ad.winRate}%</span>
              <span className="sr-only">
                {ad.wins} victorias y {ad.losses} derrotas en SoloQ
              </span>
            </span>
            {streak && (
              <span
                className={cn(
                  "w-fit rounded px-1.5 text-xs font-medium",
                  recent.streak > 0
                    ? "bg-available/15 text-available"
                    : "bg-destructive/15 text-destructive",
                )}
              >
                {streak}
              </span>
            )}
          </span>
        )}
      </td>
      <td className={cn(cell, "whitespace-nowrap text-center tabular-nums")}>
        {recent.kda ? (
          <span className="grid">
            <span className="text-xs text-muted-foreground">
              {recent.kda.kills} / {recent.kda.deaths} / {recent.kda.assists}
            </span>
            <span className="font-semibold">{kdaRatio(recent.kda)}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className={cell}>
        {ad.note ? (
          <p
            title={ad.note}
            className="line-clamp-2 min-w-[10rem] max-w-[16rem] whitespace-pre-line break-words text-muted-foreground"
          >
            <LinkedText text={ad.note} />
          </p>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className={cn(cell, "whitespace-nowrap text-muted-foreground")}>
        {formatElapsed(new Date(ad.updatedAt), now)}
      </td>
      <td className={cn(cell, "whitespace-nowrap text-right")}>
        {applied && (
          <p className="mb-1 text-xs font-semibold">
            Tu postulación: {APPLICATION_STATUSES[applied.status]}
          </p>
        )}
        {canApply && (
          <ConfirmDialog
            action={applyToDuo}
            fields={{ anuncio_id: ad.id }}
            label={applied?.status === "pendiente" ? "Editar postulación" : "Postularme"}
            ariaLabel={
              applied?.status === "pendiente"
                ? `Editar tu postulación con ${ad.username}`
                : `Postularte con ${ad.username}`
            }
            variant={applied?.status === "pendiente" ? "outline" : "default"}
            title={`Postularte con ${ad.username}`}
            description="Si te acepta, los dos ven el Riot ID y el Discord del otro."
            confirmLabel={applied?.status === "pendiente" ? "Guardar nota" : "Enviar postulación"}
          >
            <div className="grid gap-2">
              <Label htmlFor={`nota-${ad.id}`}>Nota (opcional)</Label>
              <Textarea id={`nota-${ad.id}`} name="nota" rows={2} maxLength={500} />
            </div>
          </ConfirmDialog>
        )}
        {!sessionUserId && (
          // Sin sesión, primero entra y regresa al buscador.
          <Button asChild size="sm" variant="outline">
            <Link
              href="/auth/login?next=%2Fduo"
              aria-label={`Postularme con ${ad.username} (primero entras)`}
            >
              Postularme
            </Link>
          </Button>
        )}
      </td>
    </tr>
  );
}

/** Tus postulaciones a anuncios de otros. */
async function MySentApplications({ userId }: { userId: string }) {
  const mine = await getMyDuo(userId);

  return (
    <>
      {mine.sent.length > 0 && (
        <FormSection
          id="mis-postulaciones"
          title="Tus postulaciones"
          description="A los anuncios de otros jugadores."
        >
          <ul className="grid gap-3">
            {mine.sent.map((application) => (
              <li key={application.id} className="grid gap-2">
                <p>
                  Con{" "}
                  <Link
                    href={`/jugadores/${application.username}`}
                    className="font-semibold underline-offset-4 hover:underline"
                  >
                    {application.username}
                  </Link>{" "}
                  en {application.server}{" "}
                  <span className="text-sm text-muted-foreground">
                    · {APPLICATION_STATUSES[application.status]}
                  </span>
                </p>
                {application.contact && (
                  <DuoContactInfo contact={application.contact} />
                )}
                {application.status === "pendiente" && (
                  <div>
                    <ConfirmDialog
                      action={withdrawApplication}
                      fields={{ postulacion_id: application.id }}
                      label="Retirar postulación"
                      ariaLabel={`Retirar tu postulación con ${application.username}`}
                      title="¿Retirar tu postulación?"
                      description="Puedes volver a postularte mientras el anuncio siga publicado."
                      confirmLabel="Retirar"
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </FormSection>
      )}
    </>
  );
}

async function Duo({ searchParams }: { searchParams: SearchParams }) {
  const filters = readFilters(await searchParams);
  const now = new Date();
  const [ads, session, servers, ranks] = await Promise.all([
    getDuoAds(filters),
    getSession(),
    getServers(),
    getRanks(),
  ]);
  const userId = session?.profile ? session.userId : undefined;
  const sent = userId ? (await getMyDuo(userId)).sent : [];
  const rankOptions = [
    <option key="" value="">
      Cualquiera
    </option>,
    ...ranks.map(({ id, name }) => (
      <option key={id} value={id}>
        {name}
      </option>
    )),
  ];
  const roleSelect = (id: string, label: string, value?: DuoRole) => (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} name={id} defaultValue={value ?? ""}>
        <option value="">Cualquiera</option>
        {ROLE_OPTIONS.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </Select>
    </div>
  );

  return (
    <>
      {userId && <MySentApplications userId={userId} />}
      <Form
        key={JSON.stringify(filters)}
        action="/duo"
        aria-label="Filtrar anuncios"
        className="filtros"
      >
        <div className="grid gap-2">
          <Label htmlFor="servidor">Servidor</Label>
          <Select
            id="servidor"
            name="servidor"
            defaultValue={filters.server ?? ""}
          >
            <option value="">Todos</option>
            {servers.map(({ code, name }) => (
              <option key={code} value={code}>
                {code} · {name}
              </option>
            ))}
          </Select>
        </div>
        {roleSelect("busca", "Busca", filters.wanted)}
        {roleSelect("rol", "Juega", filters.role)}
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor="rango_min">Rango: desde</Label>
            <Select
              id="rango_min"
              name="rango_min"
              defaultValue={filters.minRankId ?? ""}
            >
              {rankOptions}
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="rango_max">Hasta</Label>
            <Select
              id="rango_max"
              name="rango_max"
              defaultValue={filters.maxRankId ?? ""}
            >
              {rankOptions}
            </Select>
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="microfono"
            value="si"
            defaultChecked={filters.micOnly}
            className="size-4 accent-primary"
          />
          Solo con micrófono
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
          <Link href="/duo" className="text-sm underline underline-offset-4">
            Quitar filtros
          </Link>
        </div>
      </Form>
      {/* min-w-0: la tabla se desplaza sola en vez de ensanchar la página. */}
      <section aria-labelledby="anuncios" className="grid min-w-0 gap-3">
        <h2 id="anuncios" className="text-xl font-semibold">
          Buscan duo
        </h2>
        {ads.length === 0 ? (
          <p className="text-muted-foreground">
            Nadie busca duo con estos filtros.
          </p>
        ) : (
          // La tabla se desplaza sola en pantallas angostas. relative: los
          // textos para lectores de pantalla no ensanchan la página.
          <div className="relative overflow-x-auto rounded-xl border bg-card">
            <table className="w-full min-w-[64rem] border-collapse text-sm">
              <caption className="sr-only">
                Anuncios de duo, del más reciente al más viejo
              </caption>
              <thead className="border-b text-xs text-muted-foreground">
                <tr>
                  {["Jugador", "Rol", "Rango", "Busca", "Recientes", "Victorias", "KDA", "Nota", "Publicado"].map(
                    (label) => (
                      <th
                        key={label}
                        scope="col"
                        className={cn(
                          "px-3 py-2.5 font-medium",
                          label === "Jugador" || label === "Nota" ? "text-left" : "text-center",
                        )}
                      >
                        {label}
                      </th>
                    ),
                  )}
                  <th scope="col" className="px-3 py-2.5">
                    <span className="sr-only">Postularse</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {ads.map((ad) => (
                  <AdRow
                    key={ad.id}
                    ad={ad}
                    now={now}
                    sessionUserId={userId}
                    applied={sent.find(({ adId }) => adId === ad.id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export default function DuoPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-7xl gap-8 px-5 pb-16 pt-8 sm:px-8">
        <PageHeading
          title="Buscador de duo"
          description="Encuentra con quién jugar SoloQ y postúlate. Para que te encuentren, publica tu anuncio desde «Publicar anuncio»; ahí también respondes a quienes se postulan. Si te aceptan, los dos ven el Riot ID y el Discord del otro."
          actions={
            <Button asChild>
              <Link href="/duo/publicar">Publicar anuncio</Link>
            </Button>
          }
        />
        <Suspense fallback={<p>Cargando…</p>}>
          <Duo searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
