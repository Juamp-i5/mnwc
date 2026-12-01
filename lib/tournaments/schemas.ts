import { z } from "zod";
import { SLUG_PATTERN } from "@/lib/slug";
import { type TablesInsert } from "@/lib/supabase/database.types";
import { idSchema } from "@/lib/teams/schemas";
import {
  FORMATS,
  BEST_OF,
  FULL_SHARE,
  MAX_GROUP_SIZE,
  MAX_TEAMS,
  MIN_GROUP_SIZE,
  MIN_POOL_SHARE,
  MIN_TEAMS,
  POOL_TYPES,
  SCHEDULES,
} from "@/lib/tournaments/options";

function oneOf<T extends string>(options: Record<T, string>, error: string) {
  return z.enum(Object.keys(options) as T[], { error });
}

/** Número con hasta dos decimales, en centésimas y sin flotantes. */
function hundredths(error: string) {
  return z
    .string({ error })
    .trim()
    .regex(/^\d{1,7}(\.\d{1,2})?$/, error)
    .transform((value) => {
      const [units, decimals = ""] = value.split(".");
      return Number(units) * 100 + Number(decimals.padEnd(2, "0"));
    });
}

/**
 * Un instante con su zona, como lo manda DateTimeField: el navegador ya
 * convirtió la hora de quien escribe a UTC. Sin zona no se sabe qué hora es.
 */
export function localDateTime(error: string) {
  return z.iso
    .datetime({ offset: true, error })
    .transform((value) => new Date(value).toISOString());
}

// Un campo vacío envía "" y uno ausente, undefined.
export const rank = z.preprocess(
  (value) => value || null,
  z.coerce
    .number({ error: "Elige un rango de la lista." })
    .int()
    .positive()
    .nullable(),
);

const NAME_MESSAGE = "El nombre debe tener entre 3 y 80 caracteres.";
const CAPACITY_MESSAGE = `El cupo debe ser un entero de hasta ${MAX_TEAMS} equipos.`;
const MINIMUM_MESSAGE = `El mínimo debe ser de al menos ${MIN_TEAMS} equipos.`;

const base = z
  .object({
    nombre: z
      .string({ error: "Escribe un nombre." })
      .trim()
      .min(3, NAME_MESSAGE)
      .max(80, NAME_MESSAGE),
    descripcion: z
      .string()
      .trim()
      .max(5000, "La descripción debe tener hasta 5000 caracteres.")
      .transform((value) => value || null),
    formato: oneOf(FORMATS, "Elige un formato."),
    rango_min_id: rank,
    rango_max_id: rank,
    tipo_horario: oneOf(SCHEDULES, "Elige un tipo de horario."),
    inscripcion_abre_en: localDateTime("Escribe la fecha de apertura."),
    inscripcion_cierra_en: localDateTime("Escribe la fecha de cierre."),
    inicio_en: localDateTime("Escribe la fecha de inicio."),
    // Opcional y solo informativa.
    fin_en: z.preprocess(
      (value) => value || null,
      localDateTime("Escribe la fecha de fin.").nullable(),
    ),
    minimo_equipos: z.coerce
      .number({ error: MINIMUM_MESSAGE })
      .int(MINIMUM_MESSAGE)
      .min(MIN_TEAMS, MINIMUM_MESSAGE),
    cupo_equipos: z.coerce
      .number({ error: CAPACITY_MESSAGE })
      .int(CAPACITY_MESSAGE)
      .max(MAX_TEAMS, CAPACITY_MESSAGE),
    cuota: hundredths("Escribe la cuota en dólares, con hasta dos decimales."),
    tipo_bolsa: oneOf(POOL_TYPES, "Elige un tipo de bolsa."),
    bolsa_fija: z.string().optional(),
    bolsa_variable: z.string().optional(),
    equipos_por_grupo: z.string().optional(),
    clasifican_por_grupo: z.string().optional(),
  })
  .refine((t) => t.inscripcion_abre_en < t.inscripcion_cierra_en, {
    error: "La inscripción debe cerrar después de abrir.",
    path: ["inscripcion_cierra_en"],
  })
  .refine((t) => t.inscripcion_cierra_en <= t.inicio_en, {
    error: "El torneo no puede empezar antes del cierre de inscripciones.",
    path: ["inicio_en"],
  })
  .refine((t) => !t.fin_en || t.fin_en > t.inicio_en, {
    error: "El torneo termina después de empezar.",
    path: ["fin_en"],
  })
  .refine((t) => t.minimo_equipos <= t.cupo_equipos, {
    error: "El mínimo no puede ser mayor que el cupo.",
    path: ["minimo_equipos"],
  })
  .refine(
    // Los ids de rangos van de menor a mayor.
    ({ rango_min_id: min, rango_max_id: max }) => !min || !max || min <= max,
    {
      error: "El rango mínimo no puede ser mayor que el máximo.",
      path: ["rango_max_id"],
    },
  );

const GROUP_SIZE_MESSAGE = `Cada grupo debe tener de ${MIN_GROUP_SIZE} a ${MAX_GROUP_SIZE} equipos.`;

/** Solo con formato de grupos; en los demás no se guarda nada. */
const groups = z
  .object({
    equipos_por_grupo: z.coerce
      .number({ error: GROUP_SIZE_MESSAGE })
      .int(GROUP_SIZE_MESSAGE)
      .min(MIN_GROUP_SIZE, GROUP_SIZE_MESSAGE)
      .max(MAX_GROUP_SIZE, GROUP_SIZE_MESSAGE),
    clasifican_por_grupo: z.coerce
      .number({ error: "Escribe cuántos pasan por grupo." })
      .int("Escribe cuántos pasan por grupo.")
      .min(1, "Al menos 1 equipo pasa por grupo."),
  })
  .refine((g) => g.clasifican_por_grupo < g.equipos_por_grupo, {
    error: "No pueden pasar todos los equipos del grupo.",
  });

const fixedPool = hundredths("Escribe el monto de la bolsa en dólares.");
const variablePool = hundredths("Escribe el porcentaje de la bolsa.")
  .refine((share) => share >= MIN_POOL_SHARE, {
    error: "Al menos el 70 % de las inscripciones va a la bolsa.",
    abort: true,
  })
  .refine((share) => share <= FULL_SHARE, {
    error: "La bolsa no puede pasar del 100 % de las inscripciones.",
  });

/** Del formulario a las columnas de torneos. */
export const tournamentSchema = base.transform(
  (
    {
      cuota,
      bolsa_fija,
      bolsa_variable,
      equipos_por_grupo,
      clasifican_por_grupo,
      ...torneo
    },
    context,
  ) => {
    function invalid(message: string) {
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    const isFixed = torneo.tipo_bolsa === "fija";
    const pool = isFixed
      ? fixedPool.safeParse(bolsa_fija)
      : variablePool.safeParse(bolsa_variable);

    if (!pool.success) return invalid(pool.error.issues[0].message);
    const grouping =
      torneo.formato === "grupos"
        ? groups.safeParse({ equipos_por_grupo, clasifican_por_grupo })
        : null;
    if (grouping && !grouping.success) {
      return invalid(grouping.error.issues[0].message);
    }
    if (!isFixed && cuota === 0) {
      return invalid("Una bolsa variable necesita una cuota.");
    }
    if (
      isFixed &&
      pool.data * FULL_SHARE < cuota * torneo.cupo_equipos * MIN_POOL_SHARE
    ) {
      return invalid(
        "La bolsa fija debe ser al menos el 70 % de la cuota por el cupo.",
      );
    }
    return {
      ...torneo,
      cuota_centavos: cuota,
      bolsa_fija_centavos: isFixed ? pool.data : null,
      bolsa_variable_pb: isFixed ? null : pool.data,
      equipos_por_grupo: grouping?.data?.equipos_por_grupo ?? null,
      clasifican_por_grupo: grouping?.data?.clasifican_por_grupo ?? null,
    } satisfies Omit<TablesInsert<"torneos">, "slug" | "creado_por">;
  },
);

export const tournamentIdSchema = z.object({ torneo_id: idSchema });

export const matchIdSchema = z.object({ partido_id: idSchema });

/** Una apelación: por el resultado o por otro problema, con qué pasó. */
export const appealSchema = z.object({
  partido_id: idSchema,
  tipo: z.enum(["resultado", "otro"], { error: "Elige de qué es la apelación." }),
  descripcion: z
    .string({ error: "Cuenta qué pasó en al menos 10 caracteres." })
    .trim()
    .min(10, "Cuenta qué pasó en al menos 10 caracteres.")
    .max(2000, "La descripción debe tener hasta 2000 caracteres."),
});

/** El admin acepta o rechaza, siempre con respuesta. */
export const resolveAppealSchema = z.object({
  apelacion_id: idSchema,
  aceptar: z.enum(["true", "false"]).transform((value) => value === "true"),
  respuesta: z
    .string({ error: "Escribe la respuesta." })
    .trim()
    .min(1, "Escribe la respuesta.")
    .max(2000, "La respuesta debe tener hasta 2000 caracteres."),
});

/** Fecha y hora de un partido; vacía, se le quita. */
export const scheduleSchema = z.object({
  partido_id: idSchema,
  programado_en: z.preprocess(
    (value) => value || null,
    localDateTime("Escribe la fecha y hora del partido.").nullable(),
  ),
});

const reason = {
  motivo: z
    .string({ error: "Escribe el motivo." })
    .trim()
    .min(1, "Escribe el motivo.")
    .max(500, "El motivo debe tener hasta 500 caracteres."),
};

export const cancelSchema = tournamentIdSchema.extend(reason);

export const registrationSchema = tournamentIdSchema.extend({
  equipo_id: idSchema,
  slug: z.string().regex(SLUG_PATTERN),
});

export const cancelRegistrationSchema = z.object({
  inscripcion_id: idSchema,
  ...reason,
});

const bestOf = z.coerce
  .number({ error: "Elige a cuántos juegos." })
  .refine((value) => Object.hasOwn(BEST_OF, value), "Elige a cuántos juegos.");

export const startSchema = tournamentIdSchema.extend({
  mejor_de: bestOf,
  // Solo con llave de eliminación; sin ella, la final no existe.
  mejor_de_final: bestOf.optional(),
});

export const stageIdSchema = z.object({ etapa_id: idSchema });

export const closeStageSchema = z.object({
  etapa_id: idSchema,
  mejor_de: bestOf,
  mejor_de_final: bestOf,
});

const result = {
  partido_id: idSchema,
  ganador_id: idSchema,
  marcador: z.string({ error: "Elige el marcador." }).max(5),
};

/** La captura es opcional; su carpeta la revisa la acción con isCapturePath. */
export const reportSchema = z.object({
  ...result,
  captura_ruta: z
    .string()
    .max(80)
    .optional()
    .transform((value) => value || null),
});

export const resolveSchema = z.object({ ...result, ...reason });

/** Los puestos llegan como puesto_<participante>; el orden lo arma tieOrder. */
export const tieSchema = z
  .object({ etapa_id: idSchema, ...reason })
  .catchall(z.unknown())
  .transform(({ etapa_id, motivo, ...fields }) => ({
    etapa_id,
    motivo,
    places: Object.fromEntries(
      Object.entries(fields)
        .filter(([key]) => /^puesto_[1-9]\d*$/.test(key))
        .map(([key, value]) => [Number(key.slice(7)), Number(value)]),
    ),
  }));

export const releaseSchema = cancelRegistrationSchema.extend({
  jugador_id: z.uuid(),
});

export const prizeIdSchema = z.object({ pago_id: idSchema });

/** La carpeta del comprobante la revisa la acción con isProofPath. */
export const prizePaidSchema = prizeIdSchema.extend({
  comprobante_ruta: z.string({ error: "Sube el comprobante del pago." }).max(80),
});

export const prizeVoidSchema = prizeIdSchema.extend(reason);
