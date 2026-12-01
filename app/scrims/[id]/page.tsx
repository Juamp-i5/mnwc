import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ScrimActions } from "@/components/scrim-actions";
import { scrimTitle } from "@/components/scrim-card";
import { SiteHeader } from "@/components/site-header";
import { TournamentDate } from "@/components/tournament-date";
import { getSession, isAdmin } from "@/lib/auth/session";
import { getScrim, getScrimContact, type Scrim } from "@/lib/scrims/queries";
import { describeServers, SCRIM_FORMATS, scrimView } from "@/lib/scrims/status";
import { ID_PATTERN } from "@/lib/slug";
import { getMyTeams } from "@/lib/teams/queries";
import { formatRankRange } from "@/lib/tournaments/format";

type Params = Promise<{ id: string }>;

async function readScrim(params: Params) {
  const { id } = await params;
  return ID_PATTERN.test(id) ? getScrim(Number(id)) : null;
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const scrim = await readScrim(params);
  if (!scrim) return { title: "Scrim no encontrada" };
  return {
    title: `Scrim de ${scrim.host.nombre}`,
    description: `Scrim ${SCRIM_FORMATS[scrim.format].toLowerCase()} en ${describeServers(scrim)}.`,
  };
}

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 p-4 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function TeamLink({ team }: { team: { nombre: string; slug: string } }) {
  return (
    <Link href={`/equipos/${team.slug}`} className="underline underline-offset-4">
      {team.nombre}
    </Link>
  );
}

async function Contact({
  scrim,
  role,
}: {
  scrim: Scrim;
  role: "anfitrion" | "rival";
}) {
  const contact = await getScrimContact(scrim.id);
  const other = role === "anfitrion" ? scrim.rival : scrim.host;
  if (!contact || !other) return null;

  return (
    <section aria-labelledby="contacto" className="grid gap-3">
      <h2 id="contacto" className="text-xl font-semibold">
        Contacto
      </h2>
      <p className="break-words">
        Propietario de <TeamLink team={other} />: {contact.username}.
      </p>
      {contact.discordUsername && contact.discordId ? (
        <p className="break-words">
          Discord:{" "}
          <a
            href={`https://discord.com/users/${contact.discordId}`}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            {contact.discordUsername}
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
        </p>
      ) : (
        <p className="text-muted-foreground">
          No entró con Discord, así que no tenemos cómo mostrarte su contacto.
          Búscalo por su nombre de usuario.
        </p>
      )}
    </section>
  );
}

async function ScrimContent({ params }: { params: Params }) {
  const [scrim, session, canModerate] = await Promise.all([
    readScrim(params),
    getSession(),
    isAdmin(),
  ]);
  if (!scrim) notFound();

  const teams = session?.profile ? await getMyTeams(session.userId) : [];
  const captained = teams.filter(({ canManage }) => canManage);
  const view = scrimView(
    scrim,
    captained.map(({ team }) => team.id),
    new Date(),
  );

  return (
    <>
      <div className="grid gap-1">
        <h1 className="break-words text-3xl font-bold">{scrimTitle(scrim)}</h1>
        <p className="font-medium text-primary">{view.label}</p>
      </div>
      <ScrimActions
        scrim={scrim}
        view={view}
        teamNames={new Map(captained.map(({ team }) => [team.id, team.nombre]))}
        isAdmin={canModerate}
      />
      <section aria-labelledby="detalles" className="grid gap-3">
        <h2 id="detalles" className="text-xl font-semibold">
          Detalles
        </h2>
        <dl className="divide-y rounded-xl border">
          <Detail label="Anfitrión">
            <TeamLink team={scrim.host} />
          </Detail>
          {scrim.rival && (
            <Detail label="Rival">
              <TeamLink team={scrim.rival} />
            </Detail>
          )}
          <Detail label="Empieza">
            <TournamentDate iso={scrim.startsAt} />
          </Detail>
          <Detail label="Formato">{SCRIM_FORMATS[scrim.format]}</Detail>
          <Detail label={scrim.server ? "Servidor" : "Se busca en"}>
            {describeServers(scrim)}
          </Detail>
          <Detail label="Rango buscado">
            {formatRankRange(scrim.minRank, scrim.maxRank)}
          </Detail>
        </dl>
      </section>
      {view.showContact && view.role && (
        <Contact scrim={scrim} role={view.role} />
      )}
    </>
  );
}

export default function ScrimPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-2xl gap-8 px-5 py-12">
        <p>
          <Link href="/scrims" className="underline underline-offset-4">
            Volver a scrims
          </Link>
        </p>
        <Suspense fallback={<p>Cargando…</p>}>
          <ScrimContent params={params} />
        </Suspense>
      </main>
    </>
  );
}
