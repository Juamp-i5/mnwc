import { FormSection } from "@/components/form-section";
import {
  InputField,
  SelectField,
  type Option,
} from "@/components/form-fields";
import { DateTimeField } from "@/components/local-time";
import { PrizePoolFields } from "@/components/prize-pool-fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  const rankOptions: Option[] = [
    ["", "Sin límite"],
    ...ranks.map(({ id, name }): Option => [id, name]),
  ];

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
