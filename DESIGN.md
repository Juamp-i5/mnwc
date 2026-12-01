---
name: Mythical Northwest Carnaval
description: Torneos y scrims de League of Legends para LAN, montados como un puesto de destreza de feria de noche.
colors:
  noche-indigo: "#121735"
  tablero-indigo: "#1B2350"
  bermellon: "#D42A1E"
  lona: "#F4EFE6"
  foco: "#FFE3A1"
  amarillo-feria: "#FFC414"
  noche-card: "#181F49"
  noche-muted: "#202855"
  noche-accent: "#262F5E"
  noche-border: "#2F3765"
  noche-input: "#374176"
  noche-texto-suave: "#B4B8CF"
  noche-destructivo: "#F05442"
  lona-card: "#FBF9F4"
  lona-muted: "#E6DED1"
  lona-accent: "#E3DAC9"
  lona-border: "#D0C5B3"
  lona-input: "#C5B6A0"
  lona-texto-suave: "#424767"
  lona-destructivo: "#B7251A"
  pared-premios: "#2A1A14"
  foco-fundido: "#6B6552"
  casquillo: "#2B2418"
typography:
  display:
    fontFamily: "Bungee, Archivo, sans-serif"
    fontSize: "clamp(3.5rem, 9vw, 6rem)"
    fontWeight: 400
    lineHeight: 0.9
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Bungee, Archivo, sans-serif"
    fontSize: "3rem"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.01em"
  title:
    fontFamily: "Bungee, Archivo, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.25
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
  body-lead:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1rem
    letterSpacing: "0.025em"
  ui:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.25rem
rounded:
  sm: "2px"
  base: "4px"
  full: "9999px"
spacing:
  gutter: "20px"
  stack: "12px"
  gap: "24px"
  columns: "56px"
  section: "80px"
components:
  button-primary:
    backgroundColor: "{colors.amarillo-feria}"
    textColor: "{colors.noche-indigo}"
    typography: "{typography.ui}"
    rounded: "{rounded.base}"
    padding: "0 24px"
    height: "44px"
  button-primary-dia:
    backgroundColor: "{colors.noche-indigo}"
    textColor: "{colors.amarillo-feria}"
    typography: "{typography.ui}"
    rounded: "{rounded.base}"
    padding: "0 24px"
    height: "44px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.lona}"
    rounded: "{rounded.base}"
    padding: "0 24px"
    height: "44px"
  button-outline-hover:
    backgroundColor: "{colors.noche-accent}"
  button-nav:
    backgroundColor: "transparent"
    textColor: "{colors.lona}"
    typography: "{typography.ui}"
    rounded: "{rounded.base}"
    padding: "0 12px"
    height: "32px"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.lona}"
    rounded: "{rounded.sm}"
    padding: "4px 12px"
    height: "36px"
  letrero-torneo:
    backgroundColor: "{colors.lona}"
    textColor: "{colors.noche-indigo}"
    rounded: "{rounded.sm}"
    padding: "16px"
  letrero-estado-abierto:
    backgroundColor: "{colors.bermellon}"
    textColor: "{colors.lona}"
    typography: "{typography.title}"
    padding: "8px 16px"
  tablero-reglas:
    backgroundColor: "{colors.lona}"
    textColor: "{colors.noche-indigo}"
    rounded: "{rounded.sm}"
    padding: "0 32px"
  fronton:
    backgroundColor: "{colors.tablero-indigo}"
    textColor: "{colors.lona}"
    height: "72px"
---

# Design System: Mythical Northwest Carnaval

## Overview

**Creative North Star: "El puesto de destreza de noche"**

MNWC se ve como un puesto de feria abierto de noche: el premio colgado a la vista, la cuota pintada en el tablero y un mostrador donde se entra a jugar. El suelo es una noche índigo; encima viven materiales de feria que no cambian con el tema: lona cruda, bermellón esmaltado, foquitos cálidos y un amarillo que solo aparece donde hay que actuar. La letra de rotulista (Bungee, con su sombra pintada en bermellón) pone los letreros; Archivo hace todo lo que se lee y se opera.

La noche es el tema principal y el que se carga por defecto. El día es la misma feria con luz: la lona pasa a ser el suelo y la tinta es índigo. El frontón (la cabecera) y el mostrador siguen siendo de noche también de día, porque son piezas del puesto, no del cielo. El sistema rechaza el hero oscuro de esports con neón y fila de tarjetas, y no copia la identidad de otras plataformas ni la de Riot.

El inicio es el puesto completo: toldo festoneado con foquitos, pared de premios, tablero de reglas y mostrador. Las páginas de operación (torneos, equipos, scrims, perfil) son la trastienda del mismo puesto: heredan los tokens, el frontón y el ribete del toldo, y se quedan sobrias para leer y operar.

**Key Characteristics:**
- Noche índigo como suelo; día de lona como alternativa.
- Materiales de feria con valor fijo en los dos temas (bermellón, lona, foco, amarillo).
- Amarillo feria solo para la acción.
- Letreros en Bungee con sombra pintada; lectura y operación en Archivo.
- El estado se pinta en el letrero; lo no disponible es un foco fundido.
- Esquinas casi rectas, letreros ligeramente ladeados y sombras con desenfoque.

## Colors

Una noche índigo profunda con materiales de feria saturados encima: bermellón y lona para la estructura, foco cálido para la luz y un amarillo reservado para actuar.

### Primary
- **Amarillo Feria** (amarillo-feria): el color de la acción. De noche es el fondo del botón principal (Entrar, Continuar con Discord o Google) con letra índigo. También es el color de la selección de texto, del anillo de foco de noche y del contorno de foco en los letreros de la pared de premios.

### Secondary
- **Bermellón Esmaltado** (bermellon): la estructura del puesto. Rayas del toldo y del ribete, frente del mostrador, marco del tablero de reglas, sombra pintada de los rótulos, números de los pasos, subrayado de los enlaces de texto y franja del estado "abierto" al pie de un letrero. El emblema del pie de página va en bermellón.
- **Lona Cruda** (lona): las rayas claras del toldo, el papel de los letreros colgados y del tablero de reglas, la letra sobre el mostrador. De día es el suelo de la página.

### Tertiary
- **Foco Cálido** (foco): luz, no tinta. Foquitos encendidos, el hilo de los ganchos, el resplandor que cae del toldo sobre el puesto (al 9 % de opacidad) y los textos auxiliares sobre la pared de premios.

### Neutral
- **Noche Índigo** (noche-indigo): suelo de la página de noche; tinta de los letreros de lona y de toda la página de día.
- **Tablero Índigo** (tablero-indigo): el frontón (cabecera), un paso más claro que el suelo.
- **Índigo de Tarjeta, de Superficie y de Realce** (noche-card, noche-muted, noche-accent): tarjetas, superficies secundarias y el hover de los botones de contorno y de navegación de noche.
- **Borde e Input de Noche** (noche-border, noche-input): divisores y contornos de campos y botones de contorno.
- **Texto Suave de Noche** (noche-texto-suave): textos secundarios de noche.
- **Lona de Tarjeta, de Superficie, de Realce, Borde e Input** (lona-card, lona-muted, lona-accent, lona-border, lona-input): los mismos papeles de día.
- **Texto Suave de Día** (lona-texto-suave): textos secundarios de día.
- **Rojo de Error** (noche-destructivo, lona-destructivo): acciones destructivas y errores. De día también es el anillo de foco.
- **Madera de la Pared** (pared-premios): el tablero perforado donde cuelgan los torneos.
- **Foco Fundido y Casquillo** (foco-fundido, casquillo): el foco apagado y su rosca oscura; se leen sobre la noche y sobre la lona.

### Named Rules

**La Regla del Amarillo para Actuar.** El amarillo feria solo marca acciones (botón principal, foco del teclado de noche, selección). Nunca es decoración, fondo de sección ni color de un título. De día la acción se invierte: tabla índigo con letra amarilla.

**La Regla de los Materiales Fijos.** Bermellón, lona, foco, amarillo, madera de la pared y foco fundido valen lo mismo de día y de noche. Solo cambian el suelo, la tinta y las superficies de interfaz que vienen de los tokens del tema.

**La Regla del Frontón Nocturno.** El frontón y el mostrador fijan el tema de noche aunque la página esté de día: son piezas del puesto.

## Typography

**Display Font:** Bungee (con Archivo y sans-serif de respaldo)
**Body Font:** Archivo (con system-ui y sans-serif), con eje de ancho disponible.

**Character:** Bungee es la letra del rotulista: mayúsculas de letrero, pesadas y con sombra pintada a mano. Archivo es la letra de quien opera el puesto: neutra, legible y con números tabulares para fechas y tablas.

### Hierarchy
- **Display** (400, clamp(3.5rem, 9vw, 6rem), 0.9): el renglón central del lema del inicio, entre dos renglones de clamp(1.75rem, 3.4vw, 2.75rem). Siempre como rótulo con sombra pintada.
- **Headline** (400, 2.25rem a 3rem, 1): títulos de sección del inicio ("Así se juega"), como rótulo con sombra pintada.
- **Title** (400, 1.25rem a 1.5rem, mayúsculas): nombre de un torneo en su letrero, pasos del tablero de reglas, frase del mostrador, título del puestito de scrims, el monto de la bolsa y la franja de estado.
- **Body** (400, 1rem, 1.625): texto de lectura en Archivo, a 68ch como máximo. El texto de entrada del lema usa 1.125rem a 46ch.
- **UI** (600, 0.875rem): botones, navegación y enlaces de acción.
- **Label** (600, 0.75rem, 0.025em, mayúsculas): etiquetas de datos dentro de un letrero, como "Bolsa".

### Named Rules

**La Regla del Rotulista.** Bungee es solo para rótulos y letreros: lema, títulos de sección del inicio, nombres y estados en letreros, montos de premio. Nunca para párrafos, formularios, navegación, tablas ni títulos de las páginas de operación, que van en Archivo.

**La Regla de la Sombra Pintada.** El rótulo grande lleva dos capas de sombra dura en bermellón (0.035em y 0.07em, de bermellón a bermellón oscuro), como letra pintada a mano. Es sombra de letra, nunca resplandor ni neón, y nunca se aplica a cajas.

## Layout

Una columna centrada de 72rem (max-w-6xl) con margen lateral de 20px. Las piezas de estructura del puesto (frontón, toldo, ribete, mostrador) van a todo lo ancho; el contenido vuelve a la columna.

En escritorio el primer pliegue del inicio es una rejilla de dos columnas (1.15fr y 1fr, separación de 56px): el lema a la izquierda y la pared de premios a la derecha, con el mostrador al pie. En celular la rejilla se deshace y el mostrador sube justo después del lema, antes de la pared, para que la acción quede a la vista.

Ritmo: 12px entre controles, 20 a 24px entre bloques de un mismo grupo, 80px de aire antes de una sección nueva. Las páginas de operación usan una columna estrecha de lectura dentro de la misma rejilla.

## Elevation & Depth

El puesto tiene volumen físico: los letreros cuelgan, el toldo da sombra y el mostrador sobresale. La profundidad se hace con sombras con desenfoque, siempre hacia abajo y en negro translúcido, más la luz cálida de los foquitos. No hay sombras duras desplazadas en cajas.

### Shadow Vocabulary
- **Sombra del toldo** (`drop-shadow(0 10px 10px rgb(0 0 0 / 0.45))`): el toldo festoneado proyecta sombra sobre el puesto.
- **Letrero colgado** (`box-shadow: 0 12px 24px -10px rgb(0 0 0 / 0.8)`): letreros de torneo y "Próximamente" en la pared.
- **Tablero** (`box-shadow: 0 18px 36px -18px rgb(0 0 0 / 0.75)` a `0 18px 40px -16px rgb(0 0 0 / 0.8)`): tablero de reglas y pared de premios.
- **Mostrador** (`box-shadow: 0 -8px 24px -12px rgb(0 0 0 / 0.6)`): el mostrador sobresale hacia arriba; su faldón en picos proyecta `drop-shadow(0 6px 6px rgb(0 0 0 / 0.45))`.
- **Tabla esmaltada** (`box-shadow: 0 2px 6px -1px rgb(0 0 0 / 0.45)`, al pasar `0 4px 12px -2px rgb(0 0 0 / 0.5)`): botón principal.
- **Cartel del logotipo** (`box-shadow: 0 3px 8px -2px rgb(0 0 0 / 0.6)`): el logotipo pegado en el frontón.
- **Foco encendido** (`box-shadow: 0 0 0.75rem 0.25rem rgb(255 227 161 / 0.45)`): el único brillo del sistema, y es luz de foco, no de neón.

### Named Rules

**La Regla de la Luz Cálida.** El único brillo permitido es el de los focos (foco cálido). Nada brilla en amarillo, bermellón ni en colores fríos.

## Shapes

Esquinas casi rectas: 4px para botones y superficies, 2px para letreros, tableros y campos; círculos completos solo para focos, clavijas de cupo, números de paso y clavos. El borde festoneado del toldo es de medios círculos; el faldón del mostrador corta en picos al ángulo del chevrón del logo (140 y 220 grados). Los letreros colgados se ladean entre -2 y 1.5 grados y se enderezan al pasar el puntero o al recibir el foco. El tablero de reglas lleva un marco de bermellón de 10px con un clavo en cada esquina.

## Components

### Buttons
Tablas esmaltadas: firmes y con un poco de peso.
- **Shape:** esquinas casi rectas (4px).
- **Primary:** de noche, amarillo feria con letra índigo; de día, índigo con letra amarilla. Grande de 44px de alto con 24px por lado; normal de 36px.
- **Hover / Focus:** al pasar baja al 90 % y la sombra crece; al presionar baja 1px. Foco con anillo de 2px del color de foco del tema y separación de 2px. Transición de 150ms ease-out.
- **Outline:** contorno del color de input, fondo transparente; al pasar toma el fondo de realce y el contorno se aclara. Es la acción secundaria (Arma tu equipo, Buscar scrims).
- **Ghost:** navegación del frontón (Torneos, Scrims); solo toma fondo al pasar.

### Cards / Containers
- **Corner Style:** 2 a 4px.
- **Background:** en el inicio, letreros de lona sobre madera o noche; en operación, la superficie de tarjeta del tema con borde fino.
- **Shadow Strategy:** ver Elevation & Depth; las tarjetas de operación son planas con borde.
- **Internal Padding:** 16px en letreros, 24 a 32px en puestitos.

### Inputs / Fields
- **Style:** contorno de 1px del color de input, fondo transparente, esquinas de 2px, 36px de alto.
- **Focus:** anillo del color de foco del tema (amarillo de noche, rojo de día).
- **Disabled:** al 50 % de opacidad.

### Navigation
El frontón: banda de tablero índigo de 72px de alto como mínimo, de noche en los dos temas. A la izquierda el logotipo (identidad.png) pegado como cartel, ladeado -1.5 grados, que se endereza al pasar; a la derecha Torneos, Scrims, el cambio de tema y el menú de sesión. En el inicio le sigue el toldo completo; en las demás páginas, el ribete de 8px.

### Toldo y foquitos (solo inicio)
Rayas de bermellón y lona de 3.5rem con borde festoneado y una hilera de foquitos que se encienden de izquierda a derecha una sola vez al llegar (1.6s, cubic-bezier(0.16, 1, 0.3, 1), 0.2s de retraso). Con movimiento reducido se muestran ya encendidos. El puestito de scrims usa un toldo chico (franja de 1.75rem).

### Ribete
La versión de 8px del toldo (rayas de 1.75rem) bajo el frontón de toda página que no sea el inicio.

### Pared de premios (solo inicio)
Tablero perforado de madera oscura con hasta dos letreros de torneo colgados de ganchos. Cada gancho tiene un foco: encendido si hay inscripción abierta, fundido si no. El letrero muestra nombre, bolsa en Bungee bermellón, cuota, fecha y el cupo como clavijas (llena ocupada, vacía libre). Sin torneos, los ganchos quedan vacíos con un letrero de "Próximamente".

### Letrero de estado
El estado se pinta al pie del letrero, a todo lo ancho, en Bungee mayúsculas: bermellón con letra de lona cuando se puede inscribir; índigo al 10 % con letra índigo al 80 % cuando no.

### Tablero de reglas (solo inicio)
Lista de precios pintada: lona con marco bermellón y clavos, renglones separados por línea discontinua, número en círculo bermellón, paso en Bungee y explicación en Archivo.

### Mostrador (solo inicio)
Frente de madera esmaltada en bermellón con canto claro y faldón en picos. Fija el tema de noche: la frase en Bungee y los botones de entrar en amarillo.

### Emblema
El emblema del logo como silueta que toma el color del texto; en el pie de página va en bermellón.

## Do's and Don'ts

### Do:
- **Do** cargar la noche índigo como tema por defecto y tratar el día de lona como la alternativa.
- **Do** reservar el amarillo feria para la acción; de día, la acción es una tabla índigo con letra amarilla.
- **Do** pintar el estado en el propio letrero (franja al pie) en lugar de una etiqueta aparte.
- **Do** mostrar lo no disponible como foco fundido y lo disponible como foco encendido.
- **Do** usar Bungee solo para rótulos y letreros, y Archivo para leer y operar.
- **Do** dar a las páginas de operación los tokens, el frontón y el ribete, y nada más del puesto.
- **Do** usar identidad.png solo como logotipo, pegado como cartel en el frontón.
- **Do** dejar los ganchos vacíos con "Próximamente" cuando no hay torneos, sin inventar premios ni cifras.

### Don't:
- **Don't** tomar identidad.png (negro rayado, letras recortadas) como guía del resto del mundo; el mundo del sitio es el puesto de feria (decisión del 30 nov 2026).
- **Don't** poner el toldo completo, los foquitos, la pared de premios ni el mostrador fuera del inicio.
- **Don't** usar el amarillo como decoración, fondo de sección o color de título.
- **Don't** usar resplandores de neón ni brillos que no sean de foco cálido.
- **Don't** usar sombras duras desplazadas en cajas; la sombra dura es solo de la letra del rótulo.
- **Don't** usar el hero oscuro de esports con fila de tarjetas.
- **Don't** copiar la identidad de otras plataformas ni la de Riot.
