import Link from "next/link";
import { cancelTournament, publishTournament } from "@/app/torneos/actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type Tournament } from "@/lib/tournaments/queries";
import { isCancelable, isEditable } from "@/lib/tournaments/status";

/** La base vuelve a comprobar que quien lo usa sea admin. */
export function TournamentAdmin({
  id,
  slug,
  name,
  state,
}: Pick<Tournament, "id" | "slug" | "name" | "state">) {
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
          <div className="grid gap-2">
            <Label htmlFor="motivo">Motivo (solo lo ve la administración)</Label>
            <Input
              id="motivo"
              name="motivo"
              autoComplete="off"
              required
              maxLength={500}
            />
          </div>
        </ConfirmDialog>
      </div>
    </section>
  );
}
