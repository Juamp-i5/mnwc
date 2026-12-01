import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import {
  applyToDuo,
  publishDuoAd,
  withdrawApplication,
  withdrawDuoAd,
} from "@/app/duo/actions";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CopyButton } from "@/components/copy-button";
import { AnswerApplication } from "@/components/duo/answer-application";
import { DuoContactInfo } from "@/components/duo/duo-contact";
import { SelectField, type Option } from "@/components/form-fields";
import { LinkedText } from "@/components/linked-text";
import { SiteHeader } from "@/components/site-header";
import { CheckboxGroup } from "@/components/transfers/checkbox-group";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getSession } from "@/lib/auth/session";
import { DUO_ROLES, isExpired, type DuoRole } from "@/lib/duo/options";
import {
  APPLICATION_STATUSES,
  getDuoAds,
  getMyDuo,
  type DuoAd,
  type DuoFilters,
} from "@/lib/duo/queries";
import { formatElapsed } from "@/lib/notifications/describe";
import { getLinkedAccounts } from "@/lib/riot/server";
import { isServerCode } from "@/lib/riot/servers";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { getServers } from "@/lib/servers";
import { getRanks } from "@/lib/tournaments/queries";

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

function Tags({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li
          key={item}
          className="rounded-sm border px-2 py-0.5 text-xs font-semibold"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

const describeRoles = (roles: DuoRole[]) =>
  roles.map((role) => DUO_ROLES[role]).join(", ");

function AdCard({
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
    (!applied ||
      applied.status === "pendiente" ||
      applied.status === "retirada");
  return (
    <li className="grid gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <Avatar
          url={ad.avatarUrl}
          username={ad.username}
          size={48}
          className="size-12 text-xl"
        />
        <div className="grid min-w-0">
          <h3 className="break-words text-lg font-semibold">
            <Link
              href={`/jugadores/${ad.username}`}
              className="underline-offset-4 hover:underline"
            >
              {ad.username}
            </Link>
          </h3>
          <p className="text-sm text-muted-foreground">
            {ad.server} · {ad.rank} · publicado{" "}
            {formatElapsed(new Date(ad.updatedAt), now)}
          </p>
        </div>
      </div>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">{ad.riotId}</span>
        <CopyButton
          value={ad.riotId}
          label={`Copiar el Riot ID ${ad.riotId}`}
        />
      </p>
      <p className="text-sm">
        Juega <span className="font-semibold">{DUO_ROLES[ad.role]}</span> ·
        busca
      </p>
      <Tags items={ad.wanted.map((role) => DUO_ROLES[role])} />
      <p className="text-sm">{ad.hasMic ? "Con micrófono" : "Sin micrófono"}</p>
      {ad.note && (
        <p className="whitespace-pre-line break-words text-muted-foreground">
          <LinkedText text={ad.note} />
        </p>
      )}
      {applied && (
        <p className="text-sm font-semibold">
          Tu postulación: {APPLICATION_STATUSES[applied.status]}
        </p>
      )}
      {canApply && (
        <details>
          <summary className="w-fit cursor-pointer text-sm underline underline-offset-4">
            {applied?.status === "pendiente"
              ? "Editar tu postulación"
              : `Postularte con ${ad.username}`}
          </summary>
          <div className="pt-3">
            <ActionForm
              action={applyToDuo}
              submitLabel={
                applied?.status === "pendiente"
                  ? "Guardar nota"
                  : "Enviar postulación"
              }
            >
              <input type="hidden" name="anuncio_id" value={ad.id} />
              <div className="grid gap-2">
                <Label htmlFor={`nota-${ad.id}`}>Nota (opcional)</Label>
                <Textarea
                  id={`nota-${ad.id}`}
                  name="nota"
                  rows={2}
                  maxLength={500}
                />
              </div>
            </ActionForm>
          </div>
        </details>
      )}
      {!sessionUserId && (
        <p className="text-sm">
          <Link href="/auth/login" className="underline underline-offset-4">
            Entra
          </Link>{" "}
          para postularte.
        </p>
      )}
    </li>
  );
}

async function MyDuo({ userId, now }: { userId: string; now: Date }) {
  const [accounts, mine] = await Promise.all([
    getLinkedAccounts(userId),
    getMyDuo(userId),
  ]);

  return (
    <>
      <section
        aria-labelledby="mi-duo"
        className="grid gap-4 rounded-xl border bg-card p-4"
      >
        <h2 id="mi-duo" className="text-xl font-semibold">
          Tu anuncio
        </h2>
        {accounts.length === 0 ? (
          <p>
            Para publicar necesitas una cuenta de Riot.{" "}
            <Link href="/perfil/riot" className="underline underline-offset-4">
              Vincula una
            </Link>
            .
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Uno por cuenta, así que uno por servidor. Tu rango sale de la
              cuenta. El anuncio vence en 7 días; vuelve a publicarlo para
              renovarlo.
            </p>
            <ActionForm action={publishDuoAd} submitLabel="Publicar anuncio">
              <SelectField
                name="cuenta_riot_id"
                id="duo_cuenta"
                label="Cuenta"
                options={accounts.map(
                  ({ id, riotId, server, rank }): Option => [
                    id,
                    `${riotId} · ${server} · ${rank}`,
                  ],
                )}
              />
              <SelectField
                name="rol"
                id="duo_rol"
                label="Tu rol"
                options={ROLE_OPTIONS}
              />
              <CheckboxGroup
                name="roles_buscados"
                legend="Roles que buscas en tu duo"
                options={ROLE_OPTIONS.map(([value, label]) => [
                  String(value),
                  label,
                ])}
              />
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="microfono"
                  className="size-4 accent-primary"
                />
                Tengo micrófono
              </label>
              <div className="grid gap-2">
                <Label htmlFor="duo_nota">Nota (opcional)</Label>
                <Textarea id="duo_nota" name="nota" rows={3} maxLength={500} />
              </div>
            </ActionForm>
          </>
        )}

        {mine.ads.map((ad) => (
          <div key={ad.id} className="grid gap-3 border-t pt-4">
            <h3 className="font-semibold">
              Anuncio en {ad.server}: {DUO_ROLES[ad.role]}, busca{" "}
              {describeRoles(ad.wanted)}
            </h3>
            {isExpired(ad.expiresAt, now) && (
              <p className="text-sm font-semibold text-destructive">
                Venció y ya no se muestra. Vuelve a publicarlo para renovarlo.
              </p>
            )}
            {ad.applications.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Todavía nadie se postula.
              </p>
            ) : (
              <ul className="grid gap-3">
                {ad.applications.map((application) => (
                  <li key={application.id} className="grid gap-2">
                    <p>
                      <Link
                        href={`/jugadores/${application.username}`}
                        className="font-semibold underline-offset-4 hover:underline"
                      >
                        {application.username}
                      </Link>{" "}
                      <span className="text-sm text-muted-foreground">
                        · {APPLICATION_STATUSES[application.status]}
                      </span>
                    </p>
                    {application.note && (
                      <p className="break-words text-sm">
                        «{application.note}»
                      </p>
                    )}
                    {application.status === "pendiente" && (
                      <AnswerApplication
                        id={application.id}
                        username={application.username}
                      />
                    )}
                    {application.contact && (
                      <DuoContactInfo contact={application.contact} />
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div>
              <ConfirmDialog
                action={withdrawDuoAd}
                fields={{ anuncio_id: ad.id }}
                label="Retirar anuncio"
                ariaLabel={`Retirar el anuncio en ${ad.server}`}
                title="¿Retirar el anuncio?"
                description="Deja de mostrarse y se cierran las postulaciones pendientes."
                confirmLabel="Retirar"
              />
            </div>
          </div>
        ))}
      </section>
      {mine.sent.length > 0 && (
        <section
          aria-labelledby="mis-postulaciones"
          className="grid gap-3 rounded-xl border bg-card p-4"
        >
          <h2 id="mis-postulaciones" className="text-xl font-semibold">
            Tus postulaciones
          </h2>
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
        </section>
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
      {userId && <MyDuo userId={userId} now={now} />}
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
      <section aria-labelledby="anuncios" className="grid gap-3">
        <h2 id="anuncios" className="text-xl font-semibold">
          Buscan duo
        </h2>
        {ads.length === 0 ? (
          <p className="text-muted-foreground">
            Nadie busca duo con estos filtros.
          </p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {ads.map((ad) => (
              <AdCard
                key={ad.id}
                ad={ad}
                now={now}
                sessionUserId={userId}
                applied={sent.find(({ adId }) => adId === ad.id)}
              />
            ))}
          </ul>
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
        <div className="grid gap-2">
          <h1 className="text-3xl font-bold tracking-tight">Buscador de duo</h1>
          <p className="max-w-[60ch] text-muted-foreground">
            Encuentra con quién jugar SoloQ. Publica tu anuncio o postúlate a
            uno; si te aceptan, los dos ven el Riot ID y el Discord del otro.
          </p>
        </div>
        <Suspense fallback={<p>Cargando…</p>}>
          <Duo searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}
