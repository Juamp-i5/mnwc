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
