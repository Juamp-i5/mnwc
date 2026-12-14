import type { Metadata } from "next";
import Link from "next/link";
import { deleteAccount, saveProfile, updateAvatar } from "@/app/perfil/actions";
import { Avatar } from "@/components/avatar";
import { DiscordLink, DiscordLinkForms } from "@/components/discord-link";
import { FormPage } from "@/components/form-page";
import { FieldRow, FormSection } from "@/components/form-section";
import { ImagePicker } from "@/components/image-upload-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SelectField, type Option } from "@/components/form-fields";
import { SiteHeader } from "@/components/site-header";
import { MultiSelect } from "@/components/multi-select";
import { SocialLinkFields } from "@/components/social-links";
import {
  ResetsOnSave,
  UnsavedChangesForm,
} from "@/components/unsaved-changes-form";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { requireProfile } from "@/lib/auth/session";
import { DIRECT_MESSAGES_OPTIONS } from "@/lib/messages/schemas";
import {
  countryOptions,
  LANGUAGE_CODES,
  languageName,
} from "@/lib/profile/details";
import { AVATAR_BUCKET, AVATAR_MAX_BYTES } from "@/lib/profile/avatar";
import {
  getMyDiscord,
  getMyEmail,
  getProfileDetails,
  getSocialLinks,
} from "@/lib/profile/queries";
import { getServers } from "@/lib/servers";
import { getLinkedAccounts, isRiotEnabled } from "@/lib/riot/server";
import { FormPageSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";

export const metadata: Metadata = { title: "Editar perfil" };

async function ProfileForm() {
  const { userId, username } = await requireProfile();
  const riotEnabled = isRiotEnabled();
  const [links, details, servers, discord, email, riotAccounts] =
    await Promise.all([
      getSocialLinks(userId),
      getProfileDetails(userId),
      getServers(),
      getMyDiscord(userId),
      getMyEmail(),
      riotEnabled ? getLinkedAccounts(userId) : [],
    ]);
  return (
    <FormPage
      title="Editar perfil"
      description="Lo que se ve en tu perfil público y tu cuenta."
      actions={
        <>
          <Button asChild variant="outline">
            <Link href={`/jugadores/${username}`}>Ver mi perfil</Link>
          </Button>
        </>
      }
    >
      <UnsavedChangesForm action={saveProfile} className="grid border-b">
        <FormSection
          id="foto-nombre"
          title="Foto y nombre"
          description="Tu foto y tu nombre de usuario son públicos. Pica la foto para cambiarla."
        >
          <div className="flex flex-wrap items-start gap-6">
            <ImagePicker
              action={updateAvatar}
              bucket={AVATAR_BUCKET}
              folder={userId}
              pathField="avatar_ruta"
              maxBytes={AVATAR_MAX_BYTES}
              id="avatar"
              label="Foto de perfil"
              help="PNG, JPEG o WebP de hasta 10 MB. Al elegirla la recortas. Es pública."
              noun="foto"
              hasImage={details.avatarUrl !== null}
              crop={{ aspect: 1, width: 400, round: true }}
              round
            >
              <Avatar
                url={details.avatarUrl}
                username={username}
                size={96}
                className="size-24 text-4xl"
              />
            </ImagePicker>
            <ResetsOnSave>
              <div className="grid min-w-0 flex-1 gap-2">
                <Label htmlFor="nombre_usuario">Nombre de usuario</Label>
                <Input
                  id="nombre_usuario"
                  name="nombre_usuario"
                  defaultValue={username}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  minLength={3}
                  maxLength={30}
                  aria-describedby="nombre_usuario_ayuda"
                />
                <p
                  id="nombre_usuario_ayuda"
                  className="text-sm text-muted-foreground"
                >
                  De 3 a 30 caracteres: letras sin acentos, números, punto,
                  guion y guion bajo.
                </p>
              </div>
            </ResetsOnSave>
          </div>
        </FormSection>

        <FormSection
          id="datos"
          title="Datos"
          description="Nacionalidad, servidor e idiomas se ven en tu perfil público. La fecha de nacimiento solo se ve si la activas y tienes 18 años o más; el celular solo lo ven tú y los admins."
        >
          <ResetsOnSave>
            <FieldRow>
              <SelectField
                name="nacionalidad"
                label="Nacionalidad"
                options={[
                  ["", "Sin decir"],
                  ...countryOptions().map(({ code, name }): Option => [
                    code,
                    name,
                  ]),
                ]}
                defaultValue={details.nationality ?? ""}
              />
              <SelectField
                name="servidor"
                label="Servidor principal"
                options={[
                  ["", "Sin decir"],
                  ...servers.map(({ code, name }): Option => [
                    code,
                    `${code} · ${name}`,
                  ]),
                ]}
                defaultValue={details.server ?? ""}
              />
            </FieldRow>
            <MultiSelect
              name="idiomas"
              legend="Idiomas"
              options={LANGUAGE_CODES.map((code) => [code, languageName(code)])}
              selected={details.languages}
            />
            <FieldRow>
              <div className="grid content-start gap-2">
                <DateField
                  id="fecha_nacimiento"
                  name="fecha_nacimiento"
                  label="Fecha de nacimiento"
                  min="1900-01-01"
                  openYearsAgo={18}
                  defaultValue={details.birthDate ?? ""}
                />
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    name="mostrar_nacimiento"
                    defaultChecked={details.showBirthDate}
                    className="mt-0.5"
                  />
                  Mostrar mi fecha de nacimiento y mi edad en mi perfil público
                  (solo si tienes 18 años o más)
                </label>
              </div>
              <div className="grid content-start gap-2">
                <Label htmlFor="celular">Celular (privado)</Label>
                <Input
                  id="celular"
                  name="celular"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+52 55 1234 5678"
                  defaultValue={details.phone ?? ""}
                  aria-describedby="celular_ayuda"
                />
                <p id="celular_ayuda" className="text-xs text-muted-foreground">
                  Con lada internacional.
                </p>
              </div>
            </FieldRow>
          </ResetsOnSave>
        </FormSection>

        <FormSection
          id="redes"
          title="Redes"
          description="Se muestran en tu perfil público con su logo."
        >
          <ResetsOnSave>
            <DiscordLink
              username={discord.username}
              shown={discord.shown}
              canUnlink={discord.canUnlink}
            />
            <SocialLinkFields values={links} />
          </ResetsOnSave>
        </FormSection>

        <FormSection
          id="mensajes"
          title="Mensajes"
          description="Elige quién te puede escribir mensajes directos. Los chats de tu equipo y de tus scrims no cambian."
        >
          <ResetsOnSave>
            <div className="grid max-w-xl gap-2">
              <Label htmlFor="mensajes_directos">Quién te puede escribir</Label>
              <Select
                id="mensajes_directos"
                name="mensajes_directos"
                defaultValue={details.directMessages}
              >
                {DIRECT_MESSAGES_OPTIONS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          </ResetsOnSave>
        </FormSection>
      </UnsavedChangesForm>
      <DiscordLinkForms />

      <FormSection
        id="riot"
        title="Cuentas de Riot"
        description="Tu Riot ID y tu rango se ven en tu perfil. Para jugar un torneo necesitas la cuenta de su servidor."
      >
        {!riotEnabled ? (
          <p className="text-sm text-muted-foreground">
            Vincular tu cuenta de Riot estará disponible pronto.
          </p>
        ) : riotAccounts.length > 0 ? (
          <ul className="grid gap-1 text-sm">
            {riotAccounts.map((account) => (
              <li key={account.id}>
                <span className="font-semibold">{account.riotId}</span>{" "}
                <span className="text-muted-foreground">
                  · {account.server} · {account.rank}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Todavía no vinculas ninguna cuenta.
          </p>
        )}
        {riotEnabled && (
          <div>
            <Button
              asChild
              variant={riotAccounts.length > 0 ? "outline" : "default"}
            >
              <Link href="/perfil/riot">
                {riotAccounts.length > 0
                  ? "Administrar cuentas de Riot"
                  : "Vincular cuenta de Riot"}
              </Link>
            </Button>
          </div>
        )}
      </FormSection>

      <FormSection
        id="correo"
        title="Correo electrónico"
        description="Solo lo ven tú y los admins, para soporte."
      >
        {email.email ? (
          <div className="grid gap-1">
            <p className="break-all font-medium">{email.email}</p>
            <p className="text-sm text-muted-foreground">
              {email.source
                ? `Es el de tu cuenta de ${email.source}.`
                : "Es el de tu cuenta."}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Tu cuenta no tiene correo.
          </p>
        )}
      </FormSection>

      <FormSection
        id="eliminar"
        title="Eliminar cuenta"
        danger
        description="No se puede deshacer."
      >
        <p className="text-sm text-muted-foreground">
          Tu nombre de usuario se borra y queda libre; los torneos y partidos en
          los que jugaste se conservan sin tu nombre. Antes transfiere la
          propiedad o disuelve tus equipos.
        </p>
        <div>
          <ConfirmDialog
            action={deleteAccount}
            fields={{}}
            label="Eliminar cuenta"
            title="¿Eliminar tu cuenta?"
            description={`Se cerrará tu sesión y ${username} dejará de existir. No se puede deshacer.`}
            confirmLabel="Eliminar mi cuenta"
          >
            <div className="grid gap-2">
              <Label htmlFor="confirmacion">
                Para confirmar, escribe tu usuario: {username}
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
    </FormPage>
  );
}

export default function ProfilePage() {
  return (
    <>
      <SiteHeader />
      <Deferred fallback={<FormPageSkeleton sections={6} />}>
        <ProfileForm />
      </Deferred>
    </>
  );
}
