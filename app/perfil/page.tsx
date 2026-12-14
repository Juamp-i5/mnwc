import type { Metadata } from "next";
import Link from "next/link";
import {
  deleteAccount,
  updateAvatar,
  updateProfileDetails,
  updateSocialLinks,
  updateUsername,
} from "@/app/perfil/actions";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { DiscordLink } from "@/components/discord-link";
import { FormPage } from "@/components/form-page";
import { FieldRow, FormSection } from "@/components/form-section";
import { ImageUploadForm } from "@/components/image-upload-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SelectField, type Option } from "@/components/form-fields";
import { SiteHeader } from "@/components/site-header";
import { MultiSelect } from "@/components/multi-select";
import { SocialLinkFields } from "@/components/social-links";
import { UsernameForm } from "@/components/username-form";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireProfile } from "@/lib/auth/session";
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
import { getMyListing } from "@/lib/transfers/queries";
import { isRiotEnabled } from "@/lib/riot/server";
import { FormPageSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";

export const metadata: Metadata = { title: "Editar perfil" };

async function ProfileForm() {
  const { userId, username } = await requireProfile();
  const [links, details, servers, listing, discord, email] = await Promise.all([
    getSocialLinks(userId),
    getProfileDetails(userId),
    getServers(),
    getMyListing(userId),
    getMyDiscord(userId),
    getMyEmail(),
  ]);
  return (
    <FormPage
      title="Editar perfil"
      description="Lo que se ve en tu perfil público, tu ficha de fichajes y tu cuenta."
      actions={
        <>
          <Button asChild variant="outline">
            <Link href={`/jugadores/${username}`}>Ver mi perfil</Link>
          </Button>
          {isRiotEnabled() && (
            <Button asChild variant="outline">
              <Link href="/perfil/riot">Cuentas de Riot</Link>
            </Button>
          )}
        </>
      }
    >
      <FormSection
        id="foto-nombre"
        title="Foto y nombre"
        description="Tu foto y tu nombre de usuario son públicos."
      >
        <div className="flex flex-wrap items-center gap-5">
          <Avatar
            url={details.avatarUrl}
            username={username}
            size={80}
            className="size-20 text-3xl"
          />
          <div className="min-w-0 flex-1">
            <ImageUploadForm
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
            />
          </div>
        </div>
        <div className="border-t pt-4">
          <UsernameForm
            action={updateUsername}
            submitLabel="Guardar cambios"
            username={username}
          />
        </div>
      </FormSection>

      <FormSection
        id="datos"
        title="Datos"
        description="Nacionalidad, servidor e idiomas se ven en tu perfil público. La fecha de nacimiento solo se ve si la activas; el celular solo lo ves tú."
      >
        <ActionForm action={updateProfileDetails} submitLabel="Guardar datos">
          <FieldRow>
            <SelectField
              name="nacionalidad"
              label="Nacionalidad"
              options={[
                ["", "Sin decir"],
                ...countryOptions().map(({ code, name }): Option => [code, name]),
              ]}
              defaultValue={details.nationality ?? ""}
            />
            <SelectField
              name="servidor"
              label="Servidor principal"
              options={[
                ["", "Sin decir"],
                ...servers.map(({ code, name }): Option => [code, `${code} · ${name}`]),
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
        </ActionForm>
      </FormSection>

      <FormSection
        id="fichajes-duo"
        title="Fichajes y duo"
        description="Tu ficha para buscar equipo y tu anuncio para buscar duo se publican en sus apartados."
      >
        <p className="text-sm text-muted-foreground">
          {listing
            ? "Tienes una ficha publicada en Fichajes."
            : "No tienes una ficha publicada en Fichajes."}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/fichajes/ficha">
              {listing ? "Cambiar mi ficha en Fichajes" : "Publicar mi ficha en Fichajes"}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/duo/publicar">Publicar en duo</Link>
          </Button>
        </div>
      </FormSection>

      <FormSection id="redes" title="Redes" description="Se muestran en tu perfil público con su logo.">
        <DiscordLink
          username={discord.username}
          shown={discord.shown}
          canUnlink={discord.canUnlink}
        />
        <ActionForm action={updateSocialLinks} submitLabel="Guardar redes">
          <SocialLinkFields values={links} />
        </ActionForm>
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
                : "Es el de tu cuenta."}{" "}
              También puedes entrar con un enlace a este correo desde «Entrar».
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Tu cuenta no tiene correo.</p>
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
