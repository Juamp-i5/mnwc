import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  deleteAccount,
  updateAvatar,
  updateProfileDetails,
  updateSocialLinks,
  updateUsername,
} from "@/app/perfil/actions";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { ImageUploadForm } from "@/components/image-upload-form";
import { CenteredCard } from "@/components/centered-card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SelectField, type Option } from "@/components/form-fields";
import { SiteHeader } from "@/components/site-header";
import { ListingForm } from "@/components/transfers/listing-form";
import { SocialLinkFields } from "@/components/social-links";
import { UsernameForm } from "@/components/username-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireProfile } from "@/lib/auth/session";
import {
  countryOptions,
  LANGUAGE_CODES,
  languageName,
} from "@/lib/profile/details";
import { AVATAR_BUCKET, AVATAR_MAX_BYTES } from "@/lib/profile/avatar";
import { getProfileDetails, getSocialLinks } from "@/lib/profile/queries";
import { getServers } from "@/lib/servers";
import { getMyListing } from "@/lib/transfers/queries";
import { isRiotEnabled } from "@/lib/riot/server";

export const metadata: Metadata = { title: "Editar perfil" };

async function ProfileForm() {
  const { userId, username } = await requireProfile();
  const [links, details, servers, listing] = await Promise.all([
    getSocialLinks(userId),
    getProfileDetails(userId),
    getServers(),
    getMyListing(userId),
  ]);
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-4">
        <Avatar
          url={details.avatarUrl}
          username={username}
          size={64}
          className="size-16 text-2xl"
        />
        <ImageUploadForm
          action={updateAvatar}
          bucket={AVATAR_BUCKET}
          folder={userId}
          pathField="avatar_ruta"
          maxBytes={AVATAR_MAX_BYTES}
          id="avatar"
          label="Foto de perfil"
          help="PNG, JPEG o WebP de hasta 1 MB. Es pública."
          noun="foto"
          hasImage={details.avatarUrl !== null}
        />
      </div>
      <UsernameForm
        action={updateUsername}
        submitLabel="Guardar cambios"
        username={username}
      />
      <Button asChild variant="outline">
        <Link href={`/jugadores/${username}`}>Volver a mi perfil</Link>
      </Button>
      {isRiotEnabled() && (
        <Button asChild variant="outline">
          <Link href="/perfil/riot">Cuentas de Riot</Link>
        </Button>
      )}
      <section aria-labelledby="datos" className="grid gap-3 border-t pt-4">
        <h2 id="datos" className="font-semibold">
          Datos
        </h2>
        <ActionForm action={updateProfileDetails} submitLabel="Guardar datos">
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
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-sm font-medium">Idiomas</legend>
            <div className="grid grid-cols-2 gap-x-4">
              {LANGUAGE_CODES.map((code) => (
                <label key={code} className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="idiomas"
                    value={code}
                    defaultChecked={details.languages.includes(code)}
                    className="size-4 accent-primary"
                  />
                  {languageName(code)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 rounded-md border border-dashed p-3">
            <p className="text-sm text-muted-foreground">
              Solo tú ves tu fecha de nacimiento y tu celular. Son opcionales.
            </p>
            <div className="grid gap-2">
              <Label htmlFor="fecha_nacimiento">Fecha de nacimiento</Label>
              <Input
                id="fecha_nacimiento"
                name="fecha_nacimiento"
                type="date"
                min="1900-01-01"
                defaultValue={details.birthDate ?? ""}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="celular">Celular</Label>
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
          </div>
        </ActionForm>
      </section>
      <ListingForm listing={listing} servers={servers} />
      <section aria-labelledby="redes" className="grid gap-3 border-t pt-4">
        <h2 id="redes" className="font-semibold">
          Redes
        </h2>
        <p className="text-sm text-muted-foreground">
          Se muestran en tu perfil público.
        </p>
        <ActionForm action={updateSocialLinks} submitLabel="Guardar redes">
          <SocialLinkFields values={links} />
        </ActionForm>
      </section>
      <section aria-labelledby="eliminar" className="grid gap-2 border-t pt-4">
        <h2 id="eliminar" className="font-semibold">
          Eliminar cuenta
        </h2>
        <p className="text-sm text-muted-foreground">
          Tu nombre de usuario se borra y queda libre; los torneos y partidos en
          los que jugaste se conservan sin tu nombre. Antes transfiere la
          propiedad o disuelve tus equipos. No se puede deshacer.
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
      </section>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <>
      <SiteHeader />
      <CenteredCard title="Editar perfil">
        <Suspense fallback={<p>Cargando…</p>}>
          <ProfileForm />
        </Suspense>
      </CenteredCard>
    </>
  );
}
