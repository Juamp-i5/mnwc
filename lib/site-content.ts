// Textos e imágenes del sitio. Para cambiar una imagen, pon el archivo en
// public/images y actualiza src, width, height y alt.
// Los colores están en app/globals.css y la tipografía en app/layout.tsx.
export const site = {
  name: "Mythical Northwest Carnaval",
  shortName: "MNWC",
  description: "Torneos y scrims de esports en la región LAN.",
};

export const home = {
  title: "Compite en la región LAN",
  text: "Torneos y scrims de League of Legends para equipos. Crea tu cuenta y prepárate para competir.",
  image: { src: "/images/hero.svg", width: 1200, height: 675, alt: "" },
  features: [
    {
      title: "Torneos",
      text: "Consulta los torneos y prepara a tu equipo. Inscripciones próximamente.",
      href: "/torneos",
      image: { src: "/images/tournaments.svg", width: 800, height: 450, alt: "" },
    },
    {
      title: "Scrims",
      text: "Encuentra rivales para practicar. Próximamente.",
      href: undefined,
      image: { src: "/images/scrims.svg", width: 800, height: 450, alt: "" },
    },
  ],
};
