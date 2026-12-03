---
name: Mythical Northwest Carnaval
description: Torneos y scrims de League of Legends. Identidad sobria y oscura, pensada para escritorio.
colors:
  fondo: "#0F1115"
  tarjeta: "#171A20"
  superficie: "#1C2027"
  borde: "#262A32"
  campo: "#343A45"
  texto: "#ECEEF1"
  texto-suave: "#A3A9B3"
  acento: "#6C8CFF"
  en-juego: "#FF7A7A"
  claro-fondo: "#F6F7F9"
  claro-tarjeta: "#FFFFFF"
  claro-borde: "#DDE1E7"
  claro-texto: "#0F1115"
  claro-texto-suave: "#545C6A"
  claro-acento: "#2F4FD6"
typography:
  familia: "Inter, system-ui, sans-serif"
  titulo-pagina: { fontSize: "1.875rem", fontWeight: 700, letterSpacing: "-0.01em" }
  titulo-seccion: { fontSize: "1rem", fontWeight: 600 }
  cuerpo: { fontSize: "0.9375rem", fontWeight: 400, lineHeight: 1.5 }
  etiqueta: { fontSize: "0.75rem", fontWeight: 500 }
rounded:
  control: "6px"
  tarjeta: "12px"
  completo: "9999px"
layout:
  ancho-maximo: "1280px (max-w-7xl)"
  ancho-detalle: "1024px (max-w-5xl)"
  ancho-formulario: "768px (max-w-3xl)"
  margen: "20px; 32px desde sm"
---

# Diseño de Mythical Northwest Carnaval

Elegido el 1 dic 2026 (dirección «A · Sobrio oscuro», con la barra de partidos de la dirección C). Reemplaza el mundo de feria anterior.

## Principios

- **Sobrio y legible.** Fondo carbón, tarjetas un tono más claras y un solo acento azul. Nada de texturas, toldos ni sombras pintadas.
- **Escritorio primero.** La plataforma se usa junto al cliente de LoL. Las listas aprovechan el ancho (rejillas de 2 y 3 columnas); el celular funciona, pero no manda.
- **Un solo lugar para cada decisión.** Los colores viven en `app/globals.css` como variables (`--primary`, `--card`…); los componentes usan las clases de Tailwind (`bg-card`, `text-primary`), nunca un color escrito a mano.
- **Identidad propia.** No se copia la de otras plataformas ni la de Riot.

## Marca

- Solo el logo: el emblema blanco de `public/images/logo.png`, junto a «MNWC» en negritas. En tema claro se invierte con CSS.
- El banner con letras recortadas fue solo un ejemplo y no se usa (decidido el 1 dic 2026).

## Color

- **Acento** (`--primary`): la acción principal (Inscribir, Entrar), el enlace «Ver todas» y las marcas de estado abierto. Una sola acción con acento por bloque.
- **Superficies:** `background` para la página, `card` para los bloques y `secondary`/`accent` para chips, filas al pasar el mouse y el elemento activo del menú.
- **En juego** (`--live`): solo el punto y la etiqueta de un partido que se está jugando.
- Oscuro por defecto; el claro usa los mismos papeles. El contraste de texto es de 4.5:1 como mínimo en los dos.

## Tipografía

Inter en todo el sitio. Títulos de página en 30 px y negrita; títulos de sección en 16 px seminegrita; etiquetas pequeñas en gris suave. Los números van tabulares en tablas y fechas.

## Estructura

- **Encabezado:** logo, menú principal (Inicio, Torneos, Scrims, Equipos, Fichajes, Duo, Ranking) con la sección actual marcada, tema, campana y menú de cuenta.
- **Barra de partidos:** debajo del encabezado, una franja horizontal con los partidos en juego (punto rojo) y los próximos con su día y hora. Desaparece si no hay partidos. Cuando haya canales de transmisión, «en juego» pasará a «en vivo» con el enlace al canal.
- **Páginas de lista** (torneos, scrims, equipos, fichajes, duo, ranking): 1280 px, barra de filtros (`.filtros`) en una tarjeta y resultados en rejilla.
- **Páginas de detalle** (torneo, partido, scrim, equipo, jugador): 1024 px.
- **Formularios:** 768 px.

## Componentes

- `Card`: borde de 1 px, radio de 12 px, sin sombra.
- `Button`: radio de 6 px, sin sombra; `default` con acento, `outline` con borde.
- `SectionHeading`: título de sección con enlace opcional a la derecha.
- `TeamBadge`: logo del equipo o sus iniciales.
- `RoleIcon`: íconos de posición del cliente de LoL (CommunityDragon), pintados con `currentColor`.
- `Flag`: bandera del país en SVG (paquete `flag-icons`, MIT), siempre con el nombre del país escrito al lado o como etiqueta.
- `SocialLinkList`: logos oficiales de cada red (paquete `simple-icons`, CC0), sin recuadro y separados por «·», en áreas de 40 px que se iluminan al pasar el mouse; el usuario va en el `title` y en texto para lectores.
- Banner del perfil (dirección A, 2 dic 2026): foto, nombre y una línea con nacionalidad · equipo principal · rol principal · fecha de nacimiento y edad (solo si el jugador lo activa), separados por `DotSeparator`; debajo, las redes.
- `RoleTags`: roles como etiquetas con su ícono de posición; en Fichajes van numerados por prioridad.
- `DetailColumns` y `DetailList`: páginas de detalle en dos columnas, con los datos fijos a la derecha.
