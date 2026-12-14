import type { Metadata } from "next";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import {
  createInviteLink,
  disableInviteLink,
  invitePlayer,
  saveTeam,
} from "@/app/equipos/actions";
import { dissolveTeam, updateLogo } from "@/app/equipos/admin-actions";
import { ActionForm } from "@/components/action-form";
import {
  ResetsOnSave,
  UnsavedChangesForm,
} from "@/components/unsaved-changes-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormPage } from "@/components/form-page";
import { FormSection } from "@/components/form-section";
import { ImagePicker } from "@/components/image-upload-form";
import { CancelInvitation } from "@/components/invitation-actions";
import { InviteLink } from "@/components/invite-link";
import { LocalDateTime } from "@/components/local-time";
import { MemberTools } from "@/components/member-tools";
import { ContractFields } from "@/components/contract-fields";
import { MembershipFields } from "@/components/membership-fields";
import { MultiSelect } from "@/components/multi-select";
import { SiteHeader } from "@/components/site-header";
import { ApplicationReview } from "@/components/transfers/application-review";
import { SocialLinkFields } from "@/components/social-links";
import { TeamBadge } from "@/components/team-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { requireProfile } from "@/lib/auth/session";
import { getServers } from "@/lib/servers";
import { TEAM_FOCUS } from "@/lib/teams/details";
import { contractTerms } from "@/lib/teams/contracts";
import { formatMembership } from "@/lib/teams/format";
import { inviteLinkProblem } from "@/lib/teams/invite-link";
import { LOGO_BUCKET, LOGO_MAX_BYTES } from "@/lib/teams/logo";
import { describeTitles } from "@/lib/teams/positions";
import {
  getInviteLink,
  getSentInvitations,
  getTeam,
} from "@/lib/teams/queries";
import {
  INVITE_LINK_EXPIRY_OPTIONS,
  INVITE_LINK_MAX_ENTRIES,
  ROSTER_TYPES,
} from "@/lib/teams/schemas";
import { getTeamApplications } from "@/lib/transfers/queries";
import { FormPageSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";

type Params = Promise<{ slug: string }>;
type Team = NonNullable<Awaited<ReturnType<typeof getTeam>>>;

/** Cuándo caduca el enlace que se crea; 7 días por defecto. */
function ExpiryField({ id }: { id: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Caduca</Label>
      <Select id={id} name="caducidad" defaultValue="7">
        {INVITE_LINK_EXPIRY_OPTIONS.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
    </div>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const team = await getTeam((await params).slug);
  return { title: team ? `Editar ${team.name}` : "Equipo no encontrado" };
}

const TYPE_ORDER = Object.keys(ROSTER_TYPES);

/** Solo para el propietario y los managers; a los demás los lleva al equipo. */
async function EditTeam({ params }: { params: Params }) {
  const { userId } = await requireProfile();
  const { slug } = await params;
  const team = await getTeam(slug);
  if (!team || team.isDissolved) notFound();
  const members = team.members.toSorted(
    (a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type),
  );
  const me = members.find((member) => member.userId === userId);
  // También después de pasar la propiedad o dejar de ser manager.
  if (!me?.canManage) redirect(`/equipos/${slug}`);

  return <ManagerTools team={team} members={members} me={me} />;
}

/** Para el propietario y los managers; la base lo vuelve a comprobar. */
async function ManagerTools({
  team,
  members,
  me,
}: {
  team: Team;
  members: Team["members"];
  me: Team["members"][number];
}) {
  const [invitations, servers, inviteLink, applications] = await Promise.all([
    getSentInvitations(team.id),
    getServers(),
    getInviteLink(team.id),
    getTeamApplications(team.id),
  ]);
  const teamField = { equipo_id: team.id };
  // Después de leer la sesión y la base: la hora no se fija al compilar.
  const linkProblem = inviteLink && inviteLinkProblem(inviteLink, new Date());

  return (
    <>
      <UnsavedChangesForm action={saveTeam} className="grid border-b">
        <input type="hidden" name="equipo_id" value={team.id} />
        <input type="hidden" name="nombre_actual" value={team.name} />
        <FormSection
          id="identidad"
          title="Logo, nombre y tag"
          description="Se ven en todo el sitio. Pica el logo para cambiarlo. La dirección de la página del equipo no cambia."
        >
          <div className="flex flex-wrap items-start gap-6">
            <ImagePicker
              action={updateLogo}
              bucket={LOGO_BUCKET}
              folder={team.id}
              pathField="logo_ruta"
              fields={{ equipo_id: team.id }}
              maxBytes={LOGO_MAX_BYTES}
              id="logo"
              label="Logo"
              help="PNG, JPEG o WebP de hasta 1 MB. Es público."
              noun="logo"
              hasImage={Boolean(team.logoUrl)}
            >
              {team.logoUrl ? (
                // Sin optimizar: viene de Storage, ya limitado a 1 MB.
                <Image
                  src={team.logoUrl}
                  alt={`Logo de ${team.name}`}
                  width={80}
                  height={80}
                  unoptimized
                  className="size-20 rounded-xl object-contain"
                />
              ) : (
                <TeamBadge name={team.name} size={80} />
              )}
            </ImagePicker>
            <ResetsOnSave>
              <div className="grid min-w-0 flex-1 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="nombre_equipo">Nombre</Label>
                  <Input
                    id="nombre_equipo"
                    name="nombre"
                    defaultValue={team.name}
                    autoComplete="off"
                    required
                    minLength={3}
                    maxLength={40}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="tag">Tag</Label>
                  <Input
                    id="tag"
                    name="tag"
                    defaultValue={team.tag ?? ""}
                    aria-describedby="tag-ayuda"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={4}
                    className="w-28 uppercase"
                  />
                  <p id="tag-ayuda" className="text-sm text-muted-foreground">
                    La abreviatura del equipo, de 2 a 4 letras o números (como
                    en las transmisiones). Se ve junto al nombre en llaves y
                    tablas, y solo él en la barra de partidos. Vacío, el equipo
                    no lleva tag.
                  </p>
                </div>
              </div>
            </ResetsOnSave>
          </div>
        </FormSection>
        <FormSection
          id="datos"
          title="Datos del equipo"
          description="Los servidores, el enfoque y las redes se ven en la página del equipo."
        >
          <ResetsOnSave>
            <MultiSelect
              name="servidores"
              legend="Servidores"
              hint="Donde juega el equipo: al menos uno. En cada scrim, los equipos acuerdan en cuál servidor jugar; los torneos, por ahora, solo en LAN."
              options={servers.map(({ code, name }) => [
                code,
                `${code} · ${name}`,
              ])}
              selected={team.servers}
            />
            <div className="grid gap-2">
              <Label htmlFor="enfoque">Enfoque</Label>
              <Select id="enfoque" name="enfoque" defaultValue={team.focus}>
                {Object.entries(TEAM_FOCUS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <SocialLinkFields values={team.links} />
          </ResetsOnSave>
        </FormSection>
      </UnsavedChangesForm>
      {applications.length > 0 && (
        <FormSection
          id="postulaciones"
          title="Postulaciones"
          description="Jugadores que se postularon a su anuncio de Fichajes. Al aceptar, entran directo al equipo con el lugar que elijas."
        >
          <ul className="divide-y rounded-xl border">
            {applications.map((application) => (
              <li key={application.id}>
                <ApplicationReview {...application} />
              </li>
            ))}
          </ul>
        </FormSection>
      )}
      <FormSection
        id="miembros"
        title="Miembros"
        description="Cambia el lugar y el rol de cada uno, nombra capitán o managers, o retira a alguien. Al propietario solo lo administra él mismo."
      >
        <ul className="divide-y rounded-xl border">
          {members
            .filter((member) => !member.isOwner || me.isOwner)
            .map((member) => (
              <li key={member.userId} className="grid gap-2 p-4">
                <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span>
                    <span className="break-all font-semibold">
                      {member.username}
                    </span>
                    {describeTitles(member) && (
                      <span className="text-sm text-muted-foreground">
                        {" "}
                        · {describeTitles(member)}
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {formatMembership(member.type, member.role)}
                  </span>
                </p>
                <MemberTools
                  teamId={team.id}
                  viewerIsOwner={me.isOwner}
                  {...member}
                />
              </li>
            ))}
        </ul>
      </FormSection>
      <FormSection
        id="invitar"
        title="Invitar a un jugador"
        description="Le llega una invitación que acepta o rechaza desde Mis equipos."
      >
        <ActionForm action={invitePlayer} submitLabel="Enviar invitación">
          <input type="hidden" name="equipo_id" value={team.id} />
          <div className="grid gap-2">
            <Label htmlFor="nombre_usuario">Nombre de usuario exacto</Label>
            <Input
              id="nombre_usuario"
              name="nombre_usuario"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              minLength={3}
              maxLength={30}
            />
          </div>
          <MembershipFields />
          <ContractFields />
        </ActionForm>
        {invitations.length > 0 && (
          <>
            <h3 className="font-semibold">Invitaciones pendientes</h3>
            <ul className="divide-y rounded-xl border">
              {invitations.map(({ id, username, type, role, contract }) => (
                <li
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <p className="break-all font-medium">{username}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatMembership(type, role)}
                      {contract && ` · Contrato ${contractTerms(contract)}`}
                    </p>
                  </div>
                  <CancelInvitation id={id} username={username} />
                </li>
              ))}
            </ul>
          </>
        )}
      </FormSection>
      <FormSection
        id="invitar-enlace"
        title="Invitar con enlace"
        description={`Compártelo donde quieras: sirve para ${INVITE_LINK_MAX_ENTRIES} entradas. Entran «Sin asignar» y tú o un manager les dan tipo y rol.`}
      >
        {inviteLink ? (
          <>
            {linkProblem ? (
              <p role="status" className="text-sm font-medium">
                {linkProblem}
              </p>
            ) : (
              <InviteLink path={`/invitacion/${inviteLink.code}`} />
            )}
            <p className="text-sm text-muted-foreground">
              {inviteLink.expiresAt ? (
                <>
                  Caduca: <LocalDateTime iso={inviteLink.expiresAt} />
                </>
              ) : (
                "Sin caducidad"
              )}{" "}
              · {inviteLink.entries} de {INVITE_LINK_MAX_ENTRIES} entradas
            </p>
            <div className="flex flex-wrap gap-2">
              <ConfirmDialog
                action={createInviteLink}
                fields={teamField}
                label="Crear enlace nuevo"
                title="¿Crear un enlace nuevo?"
                description="El enlace de ahora dejará de servir. Quienes ya entraron se quedan en el equipo."
                confirmLabel="Crear enlace nuevo"
              >
                <ExpiryField id="caducidad_nuevo" />
              </ConfirmDialog>
              {!linkProblem && (
                <ConfirmDialog
                  action={disableInviteLink}
                  fields={teamField}
                  label="Desactivar enlace"
                  title="¿Desactivar el enlace?"
                  description="Nadie más podrá entrar con él. Quienes ya entraron se quedan en el equipo."
                  confirmLabel="Desactivar enlace"
                />
              )}
            </div>
          </>
        ) : (
          <ActionForm action={createInviteLink} submitLabel="Crear enlace">
            <input type="hidden" name="equipo_id" value={team.id} />
            <p className="text-sm text-muted-foreground">
              Tu equipo no tiene un enlace activo.
            </p>
            <ExpiryField id="caducidad" />
          </ActionForm>
        )}
      </FormSection>
      {me.isOwner && (
        <FormSection
          id="disolver"
          title="Disolver equipo"
          danger
          description="Solo el propietario. No se puede deshacer."
        >
          <div>
            <ConfirmDialog
              action={dissolveTeam}
              fields={{ equipo_id: team.id }}
              label="Disolver equipo"
              title="¿Disolver el equipo?"
              description={`No se puede deshacer. Todos saldrán de ${team.name} y se cancelarán las invitaciones.`}
              confirmLabel="Disolver"
            >
              <div className="grid gap-2">
                <Label htmlFor="confirmacion">
                  Escribe el nombre del equipo para confirmar
                </Label>
                <Input
                  id="confirmacion"
                  name="confirmacion"
                  autoComplete="off"
                  required
                />
              </div>
            </ConfirmDialog>
          </div>
        </FormSection>
      )}
    </>
  );
}

export default function EditTeamPage({ params }: { params: Params }) {
  return (
    <>
      <SiteHeader />
      <Deferred fallback={<FormPageSkeleton sections={7} />}>
        <EditTeamTitle params={params} />
      </Deferred>
    </>
  );
}

async function EditTeamTitle({ params }: { params: Params }) {
  const { slug } = await params;
  const team = await getTeam(slug);
  return (
    <FormPage
      title={team ? `Editar ${team.name}` : "Editar equipo"}
      back={{ href: `/equipos/${slug}`, label: "Volver al equipo" }}
    >
      <EditTeam params={params} />
    </FormPage>
  );
}
