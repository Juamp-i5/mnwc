import { z } from "zod";
import { siteToday } from "@/lib/dates";
import { ageOn } from "@/lib/profile/banner";
import { isServerCode, type ServerCode } from "@/lib/riot/servers";

/** Países ISO 3166-1; los nombres los da Intl en español. */
export const COUNTRY_CODES = [
  "AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AS", "AT", "AU", "AW", "AX", "AZ",
  "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS",
  "BT", "BV", "BW", "BY", "BZ", "CA", "CC", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN",
  "CO", "CR", "CU", "CV", "CW", "CX", "CY", "CZ", "DE", "DJ", "DK", "DM", "DO", "DZ", "EC", "EE",
  "EG", "EH", "ER", "ES", "ET", "FI", "FJ", "FK", "FM", "FO", "FR", "GA", "GB", "GD", "GE", "GF",
  "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY", "HK", "HM",
  "HN", "HR", "HT", "HU", "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IR", "IS", "IT", "JE", "JM",
  "JO", "JP", "KE", "KG", "KH", "KI", "KM", "KN", "KP", "KR", "KW", "KY", "KZ", "LA", "LB", "LC",
  "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY", "MA", "MC", "MD", "ME", "MF", "MG", "MH", "MK",
  "ML", "MM", "MN", "MO", "MP", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MY", "MZ", "NA",
  "NC", "NE", "NF", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ", "OM", "PA", "PE", "PF", "PG",
  "PH", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PW", "PY", "QA", "RE", "RO", "RS", "RU", "RW",
  "SA", "SB", "SC", "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS",
  "ST", "SV", "SX", "SY", "SZ", "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO",
  "TR", "TT", "TV", "TW", "TZ", "UA", "UG", "UM", "US", "UY", "UZ", "VA", "VC", "VE", "VG", "VI",
  "VN", "VU", "WF", "WS", "YE", "YT", "ZA", "ZM", "ZW",
] as const;

/** Los de perfiles_idiomas_idioma_ck. */
export const LANGUAGE_CODES = [
  "es", "en", "pt", "fr", "de", "it", "ru", "tr", "ar", "ko", "ja", "zh", "vi", "pl", "tl",
] as const;

const countries = new Intl.DisplayNames("es", { type: "region" });
const languages = new Intl.DisplayNames("es", { type: "language" });

/** En el orden de LANGUAGE_CODES. */
export function sortLanguages(codes: string[]): string[] {
  const order = LANGUAGE_CODES as readonly string[];
  return codes.toSorted((a, b) => order.indexOf(a) - order.indexOf(b));
}

export function countryName(code: string): string {
  return countries.of(code) ?? code;
}

export function languageName(code: string): string {
  const name = languages.of(code) ?? code;
  return name.charAt(0).toLocaleUpperCase("es") + name.slice(1);
}

/** Los países ordenados por su nombre en español. */
export function countryOptions() {
  return COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).toSorted(
    (a, b) => a.name.localeCompare(b.name, "es"),
  );
}

const PHONE_MESSAGE =
  "Escribe el celular con lada internacional, por ejemplo +52 55 1234 5678.";
const DATE_MESSAGE = "Escribe una fecha de nacimiento válida.";

// Un campo vacío envía "": es un dato que no se quiere guardar.
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? null : value), schema.nullable());

const detailsSchema = z.object({
  nacionalidad: optional(
    z.string().refine((value) => (COUNTRY_CODES as readonly string[]).includes(value), {
      error: "Elige un país de la lista.",
    }),
  ),
  servidor: optional(
    z.custom<ServerCode>(isServerCode, "Elige un servidor de la lista."),
  ),
  idiomas: z.array(
    z.enum(LANGUAGE_CODES, { error: "Elige idiomas de la lista." }),
  ),
  fecha_nacimiento: optional(
    z.iso
      .date({ error: DATE_MESSAGE })
      .refine((value) => value >= "1900-01-01", { error: DATE_MESSAGE })
      // La base lo vuelve a exigir con su propio día.
      .refine((value) => value <= new Date().toISOString().slice(0, 10), {
        error: "La fecha de nacimiento no puede ser futura.",
      }),
  ),
  // Debe coincidir con perfiles_privados_celular_ck, sin espacios ni guiones.
  celular: optional(
    z
      .string()
      .transform((value) => value.replace(/[\s().-]/g, ""))
      .refine((value) => /^\+[1-9][0-9]{7,14}$/.test(value), { error: PHONE_MESSAGE }),
  ),
  // Una casilla marcada envía "on"; sin marcar, nada.
  mostrar_nacimiento: z.boolean(),
}).refine(({ mostrar_nacimiento, fecha_nacimiento }) => !mostrar_nacimiento || fecha_nacimiento, {
  // Igual que perfiles_privados_mostrar_nacimiento_ck.
  error: "Pon tu fecha de nacimiento para mostrarla.",
}).refine(
  ({ mostrar_nacimiento, fecha_nacimiento }) =>
    !mostrar_nacimiento || !fecha_nacimiento || ageOn(fecha_nacimiento, siteToday()) >= 18,
  {
    // La base lo vuelve a exigir en actualizar_datos_perfil.
    error: "Debes tener 18 años o más para mostrar tu fecha de nacimiento.",
  },
);

export function parseProfileDetails(formData: FormData):
  | {
      data: {
        nationality: string | null;
        server: ServerCode | null;
        languages: string[];
        birthDate: string | null;
        /** Si la fecha y la edad se ven en el perfil público. */
        showBirthDate: boolean;
        phone: string | null;
      };
      error?: never;
    }
  | { error: string; data?: never } {
  const result = detailsSchema.safeParse({
    nacionalidad: formData.get("nacionalidad") ?? "",
    servidor: formData.get("servidor") ?? "",
    idiomas: formData.getAll("idiomas"),
    fecha_nacimiento: formData.get("fecha_nacimiento") ?? "",
    celular: formData.get("celular") ?? "",
    mostrar_nacimiento: formData.get("mostrar_nacimiento") === "on",
  });
  if (!result.success) return { error: result.error.issues[0].message };

  const { nacionalidad, servidor, idiomas, fecha_nacimiento, celular, mostrar_nacimiento } =
    result.data;
  return {
    data: {
      nationality: nacionalidad,
      server: servidor,
      languages: [...new Set(idiomas)],
      birthDate: fecha_nacimiento,
      showBirthDate: mostrar_nacimiento,
      phone: celular,
    },
  };
}
