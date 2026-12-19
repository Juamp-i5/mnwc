import { FormSection } from "@/components/form-section";
import { InputField, SelectField } from "@/components/form-fields";
import { DateTimeField } from "@/components/local-time";
import { PrizePoolFields } from "@/components/prize-pool-fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatHundredths } from "@/lib/tournaments/format";
import { getRanks, type Tournament } from "@/lib/tournaments/queries";
import { FormatField } from "@/components/tournament-format/format-field";
import { MAX_TEAMS, MIN_TEAMS, SCHEDULES } from "@/lib/tournaments/options";
import { RankSelect } from "@/components/rank-select";

const DEFAULT_CAPACITY = 16;

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const id = `torneo-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <FormSection group id={id} title={title}>
      {children}
    </FormSection>
  );
}

/** Los nombres de los campos son los de tournamentSchema. */
export async function TournamentFields({
  tournament,
}: {
  tournament?: Tournament;
}) {
  const ranks = await getRanks();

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
          <Textarea
            id="descripcion"
            name="descripcion"
            rows={5}
            maxLength={5000}
            defaultValue={tournament?.description ?? ""}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="tipo_horario"
            label="Horario"
            options={Object.entries(SCHEDULES)}
            defaultValue={tournament?.schedule}
          />
          <RankSelect
            id="rango_min_id"
            name="rango_min_id"
            label="Rango mínimo"
            ranks={ranks}
            edge="min"
            emptyLabel="Sin límite"
            defaultValue={tournament?.minRankId}
          />
          <RankSelect
            id="rango_max_id"
            name="rango_max_id"
            label="Rango máximo"
            ranks={ranks}
            edge="max"
            emptyLabel="Sin límite"
            defaultValue={tournament?.maxRankId}
          />
        </div>
      </Group>
      <Group title="Fechas">
        <div className="grid gap-4 sm:grid-cols-2">
          <DateTimeField
            name="inscripcion_abre_en"
            label="Abre la inscripción"
            defaultIso={tournament?.opensAt}
          />
          <DateTimeField
            name="inscripcion_cierra_en"
            label="Cierra la inscripción"
            defaultIso={tournament?.closesAt}
          />
          <DateTimeField
            name="inicio_en"
            label="Empieza el torneo"
            defaultIso={tournament?.startsAt}
          />
          <DateTimeField
            name="fin_en"
            label="Termina el torneo (opcional)"
            defaultIso={tournament?.endsAt ?? undefined}
            optional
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
            defaultValue={tournament?.capacity ?? DEFAULT_CAPACITY}
          />
        </div>
      </Group>
      <Group title="Formato">
        <FormatField
          defaultFormat={tournament?.format}
          defaultCapacity={tournament?.capacity ?? DEFAULT_CAPACITY}
          defaultGroupSize={tournament?.groupSize ?? 4}
          defaultQualifiers={tournament?.groupQualifiers ?? 2}
        />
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
