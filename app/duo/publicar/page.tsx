import { RoleLabel } from "@/components/role-icon";
import type { Metadata } from "next";
import Link from "next/link";
import { publishDuoAd, withdrawDuoAd } from "@/app/duo/actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AnswerApplication } from "@/components/duo/answer-application";
import { DuoContactInfo } from "@/components/duo/duo-contact";
import { SelectField, type Option } from "@/components/form-fields";
import { FormPage } from "@/components/form-page";
import { FieldRow, FormSection } from "@/components/form-section";
import { SiteHeader } from "@/components/site-header";
import { MultiSelect } from "@/components/multi-select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requireProfile } from "@/lib/auth/session";
import { DUO_ROLES, isExpired } from "@/lib/duo/options";
import { APPLICATION_STATUSES, getMyDuo } from "@/lib/duo/queries";
import { getLinkedAccounts } from "@/lib/riot/server";
import { FormSkeleton } from "@/components/page-skeletons";
import { Deferred } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { RoleSelect, roleIcons } from "@/components/role-select";

export const metadata: Metadata = { title: "Publicar en duo" };

const ROLE_OPTIONS: Option[] = Object.entries(DUO_ROLES);

/** Tu anuncio: publicarlo y responder a quienes se postulan. */
async function MyDuo() {
  const { userId } = await requireProfile();
  const now = new Date();
  const [accounts, mine] = await Promise.all([
    getLinkedAccounts(userId),
    getMyDuo(userId),
  ]);

  return (
    <FormSection
      id="mi-duo"
      title="Tu anuncio"
      description="Uno por cuenta, así que uno por servidor. Tu rango sale de la cuenta. El anuncio vence en 7 días; vuelve a publicarlo para renovarlo."
    >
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
          <ActionForm action={publishDuoAd} submitLabel="Publicar anuncio">
            <FieldRow>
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
              <RoleSelect id="duo_rol" name="rol" label="Tu rol" roles={DUO_ROLES} />
            </FieldRow>
            <MultiSelect
              name="roles_buscados"
              legend="Roles que buscas en tu duo"
              options={ROLE_OPTIONS.map(([value, label]) => [
                String(value),
                label,
              ])}
              icons={roleIcons(DUO_ROLES)}
            />
            <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2 rounded-md border px-3 text-sm transition-colors hover:bg-accent has-[:checked]:border-primary has-[:checked]:bg-primary/10">
              <Checkbox name="microfono" />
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
            Anuncio en {ad.server}: <RoleLabel role={ad.role}>{DUO_ROLES[ad.role]}</RoleLabel>,
            busca{" "}
            {ad.wanted.map((role, index) => (
              <span key={role}>
                {index > 0 && ", "}
                <RoleLabel role={role}>{DUO_ROLES[role]}</RoleLabel>
              </span>
            ))}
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
    </FormSection>
  );
}

export default function PublishDuoPage() {
  return (
    <>
      <SiteHeader />
      <FormPage
        title="Publicar en duo"
        description="Tu anuncio sale en el buscador de duo. Aquí también respondes a quienes se postulan."
        back={{ href: "/duo", label: "Buscador de duo" }}
      >
        <Deferred fallback={<FormSkeleton sections={1} fields={5} />}>
          <MyDuo />
        </Deferred>
      </FormPage>
    </>
  );
}
