import Link from "next/link";
import { cancelTournament, publishTournament, updateCover } from "@/app/torneos/actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ImageUploadForm } from "@/components/image-upload-form";
import { ReasonField } from "@/components/reason-field";
import { Button } from "@/components/ui/button";
import { COVER_BUCKET, COVER_MAX_BYTES } from "@/lib/tournaments/cover";
import { type Tournament } from "@/lib/tournaments/queries";
import { isCancelable, isEditable } from "@/lib/tournaments/status";

/** La base vuelve a comprobar que quien lo usa sea admin. */
export function TournamentAdmin({
  id,
  slug,
  name,
  state,
  coverPath,
}: Pick<Tournament, "id" | "slug" | "name" | "state" | "coverPath">) {
  if (!isCancelable(state)) return null;
  const fields = { torneo_id: id };

  return (
    <section aria-labelledby="administrar" className="grid gap-3">
      <h2 id="administrar" className="text-xl font-semibold">
        Administrar
      </h2>
      <div className="flex flex-wrap gap-2">
        {isEditable(state) && (
          <Button asChild size="sm" variant="outline">
            <Link href={`/torneos/${slug}/editar`}>Editar</Link>
          </Button>
        )}
        {state === "borrador" && (
          <ConfirmDialog
            action={publishTournament}
            fields={fields}
            label="Publicar"
            title="¿Publicar el torneo?"
            description={`Todos verán ${name}. No podrá volver a ser un borrador.`}
            confirmLabel="Publicar"
            variant="default"
          />
        )}
        <ConfirmDialog
          action={cancelTournament}
          fields={fields}
          label="Cancelar torneo"
          title="¿Cancelar el torneo?"
          description={`No se puede deshacer. ${
            state === "borrador"
              ? `${name} dejará de aparecer.`
              : `${name} se mostrará como cancelado.`
          }`}
          confirmLabel="Cancelar torneo"
        >
          <ReasonField id="motivo" />
        </ConfirmDialog>
      </div>
      <ImageUploadForm
        action={updateCover}
        bucket={COVER_BUCKET}
        folder={id}
        pathField="portada_ruta"
        fields={fields}
        maxBytes={COVER_MAX_BYTES}
        id="portada"
        label="Portada"
        help="PNG, JPEG o WebP de hasta 2 MB, idealmente de 1200 × 400. Es pública."
        noun="portada"
        hasImage={coverPath !== null}
      />
    </section>
  );
}
