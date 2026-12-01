import { publishAd, withdrawAd } from "@/app/fichajes/actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SelectField, type Option } from "@/components/form-fields";
import { CheckboxGroup } from "@/components/transfers/checkbox-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LANGUAGE_CODES, languageName } from "@/lib/profile/details";
import { type Server } from "@/lib/servers";
import { TRANSFER_ROLES } from "@/lib/transfers/options";
import { type getTeamAd } from "@/lib/transfers/queries";

type Ad = Awaited<ReturnType<typeof getTeamAd>>;

/** El anuncio del equipo en fichajes: publicarlo, cambiarlo o retirarlo. */
export function AdForm({
  teamId,
  ad,
  servers,
  teamServers,
  ranks,
}: {
  teamId: number;
  ad: Ad;
  servers: Server[];
  teamServers: string[];
  ranks: { id: number; name: string }[];
}) {
  const rankOptions: Option[] = [["", "Cualquiera"], ...ranks.map(({ id, name }): Option => [id, name])];
  return (
    <section aria-labelledby="anuncio" className="grid gap-4">
      <h2 id="anuncio" className="text-xl font-semibold">
        Anuncio de fichaje
      </h2>
      <p className="text-sm text-muted-foreground">
        {ad
          ? "Tu equipo está en Fichajes. Cámbialo o retíralo cuando quieras."
          : "Publica qué buscan para que los jugadores los encuentren en Fichajes."}
      </p>
      <ActionForm action={publishAd} submitLabel={ad ? "Guardar anuncio" : "Publicar anuncio"}>
        <input type="hidden" name="equipo_id" value={teamId} />
        <CheckboxGroup
          name="roles"
          legend="Roles que buscan"
          options={Object.entries(TRANSFER_ROLES)}
          checked={ad?.roles}
        />
        <CheckboxGroup
          name="servidores"
          legend="Servidores"
          options={servers.map(({ code }) => [code, code])}
          checked={ad?.servers ?? teamServers}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="rango_min_id"
            id="anuncio_rango_min"
            label="Rango de SoloQ: desde"
            options={rankOptions}
            defaultValue={ad?.minRankId ?? ""}
          />
          <SelectField
            name="rango_max_id"
            id="anuncio_rango_max"
            label="Rango de SoloQ: hasta"
            options={rankOptions}
            defaultValue={ad?.maxRankId ?? ""}
          />
        </div>
        <CheckboxGroup
          name="idiomas"
          legend="Idiomas del equipo"
          options={LANGUAGE_CODES.map((code) => [code, languageName(code)])}
          checked={ad?.languages}
        />
        <div className="grid gap-2">
          <Label htmlFor="anuncio_descripcion">Descripción</Label>
          <Textarea
            id="anuncio_descripcion"
            name="descripcion"
            rows={4}
            maxLength={2000}
            required
            defaultValue={ad?.description ?? ""}
            aria-describedby="anuncio_descripcion_ayuda"
          />
          <p id="anuncio_descripcion_ayuda" className="text-xs text-muted-foreground">
            Puedes poner enlaces, por ejemplo a su Discord.
          </p>
        </div>
      </ActionForm>
      {ad && (
        <div>
          <ConfirmDialog
            action={withdrawAd}
            fields={{ equipo_id: teamId }}
            label="Retirar anuncio"
            title="¿Retirar el anuncio?"
            description="Tu equipo deja de aparecer en Fichajes. Puedes volver a publicarlo."
            confirmLabel="Retirar"
          />
        </div>
      )}
    </section>
  );
}
