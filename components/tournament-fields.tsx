import {
  InputField,
  SelectField,
  type Option,
} from "@/components/form-fields";
import { PrizePoolFields } from "@/components/prize-pool-fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TIME_ZONE_LABEL, toLocalDateTime } from "@/lib/tournaments/dates";
import { formatHundredths } from "@/lib/tournaments/format";
import { getRanks, type Tournament } from "@/lib/tournaments/queries";
import {
  FORMATS,
  MAX_GROUP_SIZE,
  MAX_TEAMS,
  MIN_GROUP_SIZE,
  MIN_TEAMS,
  SCHEDULES,
} from "@/lib/tournaments/options";

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="grid gap-4 rounded-xl border p-4">
      <legend className="px-1 font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

/** Los nombres de los campos son los de tournamentSchema. */
export async function TournamentFields({
  tournament,
}: {
  tournament?: Tournament;
}) {
  const ranks = await getRanks();
  const rankOptions: Option[] = [
    ["", "Sin límite"],
    ...ranks.map(({ id, name }): Option => [id, name]),
  ];
  const date = (iso?: string) => iso && toLocalDateTime(iso);

  return (
    <>
      <Group title="Datos">
        <InputField
          name="nombre"
          label="Nombre"
          autoComplete="off"
          minLength={3}
          maxLength={80}
          defaultValue={tournament?.name}
        />
        <div className="grid gap-2">
          <Label htmlFor="descripcion">Descripción (opcional)</Label>
          <textarea
            id="descripcion"
            name="descripcion"
            rows={5}
            maxLength={5000}
            defaultValue={tournament?.description ?? ""}
            className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="formato"
            label="Formato"
            options={Object.entries(FORMATS)}
            defaultValue={tournament?.format}
          />
          <SelectField
            name="tipo_horario"
            label="Horario"
            options={Object.entries(SCHEDULES)}
            defaultValue={tournament?.schedule}
          />
          <SelectField
            name="rango_min_id"
            label="Rango mínimo"
            options={rankOptions}
            defaultValue={tournament?.minRankId ?? ""}
          />
          <SelectField
            name="rango_max_id"
            label="Rango máximo"
            options={rankOptions}
            defaultValue={tournament?.maxRankId ?? ""}
          />
        </div>
      </Group>
      <Group title="Fechas">
        <p className="text-sm text-muted-foreground">
          En {TIME_ZONE_LABEL}.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            name="inscripcion_abre_en"
            label="Abre la inscripción"
            type="datetime-local"
            defaultValue={date(tournament?.opensAt)}
          />
          <InputField
            name="inscripcion_cierra_en"
            label="Cierra la inscripción"
            type="datetime-local"
            defaultValue={date(tournament?.closesAt)}
          />
          <InputField
            name="inicio_en"
            label="Empieza el torneo"
            type="datetime-local"
            defaultValue={date(tournament?.startsAt)}
          />
        </div>
      </Group>
      <Group title="Equipos">
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            name="minimo_equipos"
            label="Mínimo de equipos"
            type="number"
            min={MIN_TEAMS}
            max={MAX_TEAMS}
            defaultValue={tournament?.minimum ?? MIN_TEAMS}
          />
          <InputField
            name="cupo_equipos"
            label="Cupo de equipos"
            type="number"
            min={MIN_TEAMS}
            max={MAX_TEAMS}
            defaultValue={tournament?.capacity ?? 16}
          />
        </div>
      </Group>
      <Group title="Grupos">
        <p id="grupos_ayuda" className="text-sm text-muted-foreground">
          Solo con formato de grupos. Los primeros de cada grupo pasan a
          eliminación directa.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            name="equipos_por_grupo"
            label="Equipos por grupo"
            type="number"
            min={MIN_GROUP_SIZE}
            max={MAX_GROUP_SIZE}
            required={false}
            aria-describedby="grupos_ayuda"
            defaultValue={tournament?.groupSize ?? 4}
          />
          <InputField
            name="clasifican_por_grupo"
            label="Pasan por grupo"
            type="number"
            min={1}
            max={MAX_GROUP_SIZE - 1}
            required={false}
            aria-describedby="grupos_ayuda"
            defaultValue={tournament?.groupQualifiers ?? 2}
          />
        </div>
      </Group>
      <Group title="Cuota y bolsa">
        <div className="grid gap-2">
          <Label htmlFor="cuota">Cuota por equipo (USD)</Label>
          <Input
            id="cuota"
            name="cuota"
            type="number"
            min={0}
            step={0.01}
            required
            defaultValue={formatHundredths(tournament?.entryFee ?? 0)}
            aria-describedby="cuota_ayuda"
          />
          <p id="cuota_ayuda" className="text-xs text-muted-foreground">
            0 es gratis. Por ahora, un torneo con cuota se guarda pero no se
            puede publicar.
          </p>
        </div>
        <PrizePoolFields pool={tournament?.pool} />
      </Group>
    </>
  );
}
