// Textos e imágenes del sitio. Para cambiar una imagen, pon el archivo en
// public/images y actualiza src, width, height y alt.
// Los colores están en app/globals.css y la tipografía en app/layout.tsx.
export const site = {
  name: "Mythical Northwest Carnaval",
  shortName: "MNWC",
  description: "Torneos de League of Legends en LAN y scrims para equipos de todos los servidores.",
};

// Lo exigen las políticas de Riot ("Legal Jibber Jabber"): el original en
// inglés, sin cambios, y la traducción para quien no lo lee.
export const riotNotice = {
  original: `${site.name} isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.`,
  translation: `${site.name} no está respaldado por Riot Games y no refleja las opiniones de Riot Games ni de nadie que participe oficialmente en la producción o gestión de sus propiedades. Riot Games y todas sus propiedades asociadas son marcas comerciales o marcas registradas de Riot Games, Inc.`,
};

/** Edad mínima para tener cuenta: la que pide Riot (decidido con Carlos, 12 dic 2026). */
export const MINIMUM_AGE = 13;

// Versión mínima: solo lo decidido. Carlos completa el resto.
export const terms = {
  intro: `Al crear tu perfil en ${site.name} aceptas estas reglas.`,
  sections: [
    {
      title: "Edad mínima",
      text: `Para usar ${site.name} necesitas tener ${MINIMUM_AGE} años o más, la misma edad que pide Riot Games para tener una cuenta de League of Legends.`,
    },
    {
      title: "Premios en dinero",
      text: "Los requisitos para cobrar premios en dinero, como la edad o la autorización de un tutor, se publicarán aquí antes del primer torneo con premio.",
    },
  ],
};

export type PrivacyController = { name: string; address: string; email: string };

/**
 * Quién responde por los datos: la ley pide nombre, domicilio y un correo. Lo
 * decide Carlos. Mientras sea null, no hay aviso: /privacidad da 404 y no se
 * enlaza, para no publicar uno incompleto.
 */
const privacyController = null as PrivacyController | null;

// Aviso de privacidad (ley de datos personales de México). Describe lo que el
// sitio hace hoy: si cambia lo que se guarda o con quién se comparte, cambia
// esto también.
export function privacyNotice({ name, address, email }: PrivacyController) {
  return {
    updated: "15 de diciembre de 2026",
    intro: `Qué datos usa ${site.name}, para qué, quién los ve y cómo pedir que los corrijamos o borremos.`,
    sections: [
      {
        title: "Quién es responsable",
        paragraphs: [
          `${name}, con domicilio en ${address}, es responsable de tus datos personales en ${site.name}. Para cualquier tema de privacidad escribe a ${email}.`,
        ],
      },
      {
        title: "Qué datos usamos",
        items: [
          "De tu cuenta: el correo y el nombre de la cuenta de Google o Discord con la que entras, y tu usuario de Discord si lo vinculas.",
          `De tu perfil: nombre de usuario, foto, nacionalidad, servidor, idiomas, roles, redes y la confirmación de que tienes ${MINIMUM_AGE} años o más.`,
          "Opcionales y privados: fecha de nacimiento y celular.",
          "Del juego: tus cuentas de Riot (Riot ID y rango), que consultamos a Riot Games.",
          "De tu actividad: equipos, inscripciones, scrims y sus reseñas, fichas de fichajes y duo, disponibilidad, mensajes y tickets de soporte.",
        ],
      },
      {
        title: "Para qué los usamos",
        items: [
          "Darte una cuenta y un perfil.",
          "Armar equipos, inscribirlos en torneos y organizar scrims, fichajes y duos.",
          "Poner en contacto a los equipos cuando se confirma una scrim o un duo.",
          "Atender soporte, revisar reportes y moderar el sitio.",
          "Proteger el sitio y las cuentas.",
        ],
        paragraphs: ["No vendemos tus datos ni los usamos para publicidad."],
      },
      {
        title: "Qué es público",
        items: [
          "Tu perfil: nombre de usuario, foto, nacionalidad, servidor, idiomas, Riot ID y rango, equipos, podios y redes.",
          "Lo que publicas para que otros te encuentren: tus fichas de fichajes y duo, las scrims de tu equipo y las reseñas que reciben, además de las páginas de los equipos y los resultados de torneos.",
          "Tu fecha de nacimiento, solo si eliges mostrarla y tienes 18 años o más.",
          "Tu usuario de Discord, solo si eliges mostrarlo y solo para quien tiene sesión. Cuando se confirma una scrim o un duo, lo ve el otro equipo o jugador.",
          "Tu celular nunca es público: lo ven tú y los administradores.",
        ],
      },
      {
        title: "Con quién se comparten",
        paragraphs: [
          "Con los servicios que hacen funcionar el sitio: Supabase (base de datos y cuentas), Vercel (alojamiento), Google y Discord (inicio de sesión) y Riot Games (consulta de cuentas). Pueden guardar los datos fuera de México. También con las autoridades, si la ley lo exige.",
        ],
      },
      {
        title: "Menores de edad",
        paragraphs: [
          `Necesitas tener ${MINIMUM_AGE} años o más para usar ${site.name}. Si eres menor de 18, pide a tu madre, padre o tutor que lea este aviso.`,
        ],
      },
      {
        title: "Tus derechos",
        paragraphs: [
          `Puedes pedir ver, corregir o borrar tus datos, oponerte a que los usemos o retirar tu consentimiento. Escribe a ${email} con tu nombre de usuario y lo que pides; te respondemos en un máximo de 20 días hábiles.`,
          "Tu perfil lo editas tú en Editar perfil. Al eliminar tu cuenta borramos tu foto, redes, idiomas, nacionalidad, celular, fecha de nacimiento, cuentas de Riot vinculadas, fichas de fichajes y duo y disponibilidad, y tu nombre de usuario se reemplaza por uno anónimo. Se conservan, sin tu nombre, los resultados de torneos y scrims, las reseñas de tu equipo, los mensajes que enviaste y tus tickets de soporte, porque forman parte de conversaciones e historiales de otras personas.",
        ],
      },
      {
        title: "Cookies",
        paragraphs: [
          "Solo usamos las necesarias: la de tu sesión y la preferencia de tema que guarda tu navegador. No usamos cookies de analítica ni de publicidad.",
        ],
      },
      {
        title: "Cambios",
        paragraphs: ["Si cambia este aviso, lo publicamos aquí con su nueva fecha."],
      },
    ] as { title: string; paragraphs?: string[]; items?: string[] }[],
  };
}

/** El aviso publicado, o null mientras falte el responsable. */
export const privacy = privacyController && privacyNotice(privacyController);

// El lema es aspiración de marca: nunca va con cifras que lo den por hecho.
export const home = {
  motto: { before: "La mejor liga", main: "amateur", after: "del continente" },
  text: "Torneos y scrims de League of Legends para equipos de LAN. El premio a la vista, las reglas claras y gana quien juega mejor.",
  wall: {
    title: "Próximos torneos",
    empty: "Todavía no hay torneos. El primero se anuncia aquí.",
    error: "No se pudieron cargar los torneos. Vuelve a intentarlo en un momento.",
  },
  counter: {
    guest: "Entra con tu cuenta y arma tu equipo.",
    member: "Tu equipo ya puede jugar.",
    /** Con sesión, pero sin equipo todavía. */
    noTeam: "Arma tu equipo o encuentra uno.",
  },
  rules: {
    title: "Así se juega",
    steps: [
      {
        title: "Inscribe",
        text: "El propietario o un manager inscriben a cinco titulares con su cuenta de Riot verificada. Si hay cuota, la pagan y el lugar queda apartado.",
      },
      {
        title: "Juega",
        text: "Cuando tu partido está listo hay 15 minutos para empezar. Hay llaves de eliminación, grupos, round robin y suizo.",
      },
      {
        title: "Reporta",
        text: "Reportan los dos equipos. Si coinciden, se confirma; si no, decide un admin. Nada se confirma solo ni al azar.",
      },
      {
        title: "Cobra",
        text: "Al menos el 70 % de las inscripciones va a la bolsa. El premio se paga al propietario del equipo y queda su comprobante.",
      },
    ],
  },
  scrims: {
    title: "¿Sin torneo esta semana?",
    text: "Publica el horario de tu equipo o acepta una scrim de otro. Cuando el anfitrión confirma, cada propietario ve el Discord del otro.",
    action: "Buscar scrims",
  },
};
