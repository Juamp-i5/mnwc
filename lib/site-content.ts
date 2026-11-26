// Textos e imágenes del sitio. Para cambiar una imagen, pon el archivo en
// public/images y actualiza src, width, height y alt.
// Los colores están en app/globals.css y la tipografía en app/layout.tsx.
export const site = {
  name: "Mythical Northwest Carnaval",
  shortName: "MNWC",
  description: "Torneos y scrims de esports en la región LAN.",
};

// Lo exigen las políticas de Riot ("Legal Jibber Jabber"): el original en
// inglés, sin cambios, y la traducción para quien no lo lee.
export const riotNotice = {
  original: `${site.name} isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.`,
  translation: `${site.name} no está respaldado por Riot Games y no refleja las opiniones de Riot Games ni de nadie que participe oficialmente en la producción o gestión de sus propiedades. Riot Games y todas sus propiedades asociadas son marcas comerciales o marcas registradas de Riot Games, Inc.`,
};

export const home = {
  title: "Compite en la región LAN",
  text: "Torneos y scrims de League of Legends para equipos. Crea tu cuenta y prepárate para competir.",
  image: { src: "/images/hero.svg", width: 1200, height: 675, alt: "" },
  features: [
    {
      title: "Torneos",
      text: "Consulta los torneos e inscribe a tu equipo.",
      href: "/torneos",
      image: { src: "/images/tournaments.svg", width: 800, height: 450, alt: "" },
    },
    {
      title: "Scrims",
      text: "Encuentra rivales para practicar o publica tu horario.",
      href: "/scrims",
      image: { src: "/images/scrims.svg", width: 800, height: 450, alt: "" },
    },
  ],
};
