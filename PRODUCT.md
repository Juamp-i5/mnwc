# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Principal: jugadores de League of Legends** que quieren competir en equipo, de cualquier servidor; los torneos, por ahora, son de LAN. Entran con Discord o Google, vinculan su cuenta de Riot (verificada con ícono de invocador, en su servidor) y se unen a equipos por invitación. Cualquier jugador puede crear un equipo y ser su propietario, o ser su manager; son roles, no otro público.
- **Capitanes**, como rol del jugador: arman el equipo, inscriben y pagan la inscripción de todo el equipo, reportan resultados y publican o aceptan scrims.
- **Admins** de MNWC: crean y operan torneos, deciden resultados en disputa, verifican comprobantes de premios y corrigen con motivo auditado.

Uso principal en **escritorio**, junto al cliente de LoL en la PC. El celular debe funcionar, pero no manda.

## Product Purpose

Plataforma de torneos y scrims de LoL para toda la comunidad, con torneos en LAN por ahora, y la casa de una comunidad propia que se está formando alrededor de ella. El éxito es que los jugadores encuentren aquí dónde competir con regularidad (torneos con premio y scrims para practicar) y que eso forme comunidad alrededor de MNWC.

## Positioning

MNWC no es una plataforma genérica de torneos: es la plataforma de una comunidad con identidad propia (Mythical Northwest Carnaval). Nació en LAN: en español, torneos con cobro en USD con tarjeta en todos los países de LAN. Perfiles, equipos y scrims están abiertos a todos los servidores (decidido el 30 nov 2026).

## Operating Context

- Login con Discord y Google (Supabase Auth); Riot es cuenta vinculada, no método de login. El contacto entre capitanes de una scrim confirmada es su usuario de Discord.
- Torneos: los crea un admin; seis formatos (eliminación directa y doble, grupos, round robin, suizo, play-ins); siembra por rango promedio; partidos BO1/BO3/BO5 con plazos para empezar y reportar; reportan los dos capitanes y un admin decide si no coinciden.
- Scrims: un capitán publica, otro acepta y el anfitrión confirma; pasan solas a jugadas 3 horas después del inicio.
- Notificaciones dentro de la plataforma (campana con contador y `/notificaciones`), sin avisos del navegador ni correo en la v1.
- Fechas en la zona horaria del dispositivo de cada quien, con la zona escrita (30 nov 2026).

## Capabilities and Constraints

- Alcance v1: cuentas y perfiles, equipos, torneos y scrims. Fuera: fichajes, inhouse, ladder SoloQ, buscar duo, mensajes.
- Solo League of Legends. Torneos solo en LAN; el resto de la plataforma, en todos los servidores (30 nov 2026).
- Pagos con Stripe en USD; el capitán paga y el equipo queda inscrito solo al pagar; sin baja ni reembolso por baja. Premios pagados por fuera al capitán, con comprobante que verifica un admin.
- Reglas de Riot obligatorias: ≥70 % de las inscripciones a la bolsa, ≥20 participantes por torneo (4 equipos de 5), sin apuestas ni azar, debe haber nivel gratis, y el aviso legal de Riot visible en el sitio (original en inglés y traducción; ver `lib/site-content.ts`).
- Terminología fija: torneo, scrim, equipo, capitán, titular, suplente, staff, inscripción, bolsa (fija o variable), cuota, partido, etapa, llave.
- Reglas completas y supuestos abiertos: `docs/decisiones-tecnicas.md` y `docs/preguntas-abiertas.md`. Esos documentos mandan sobre este.

## Brand Commitments

- Nombre: **Mythical Northwest Carnaval**, abreviado **MNWC**.
- Logo: emblema angular blanco sobre transparente, en `public/images/logo.png` (1797 × 971).
- Logotipo: `public/images/identidad.png` (450 × 150): el nombre en letras recortadas sobre negro rayado, con el emblema. Se usa como logotipo, no como guía del resto del sitio (decidido 30 nov 2026: el mundo visual del sitio es otro y vive en DESIGN.md).
- Lema: **"la mejor liga amateur del continente"**. Es aspiración de marca, no un hecho: los torneos son solo de LAN y la comunidad aún no existe, así que el lema nunca va acompañado de cifras, rankings ni comparaciones que lo presenten como logrado.
- Idioma de la interfaz: español. El roadmap (`docs/roadmap.md`) pide inglés y portugués de Brasil después; los textos ya viven en `lib/site-content.ts` y no se escriben a mano en los componentes.
- Identidad visual propia; no copiar la de otras plataformas ni la de Riot.

## Evidence on Hand

- Logo (ruta arriba). Las ilustraciones `public/images/hero.svg`, `tournaments.svg` y `scrims.svg` son provisionales.
- La comunidad aún no existe: no hay miembros, torneos pasados, ganadores, testimonios ni cifras. No inventar ninguno de ellos ni sugerir una trayectoria que no hay.

## Product Principles

1. **Comunidad antes que catálogo.** MNWC es un lugar al que se pertenece, no un listado de eventos; lo que muestre debe sentirse de esta comunidad.
2. **Reglas claras, dinero claro.** Cuotas, bolsa, plazos y resultados se ven antes de comprometerse; nada se confirma solo ni al azar.
3. **El jugador primero.** Cualquier jugador debe poder entrar, vincular Riot y encontrar dónde competir sin ayuda; los flujos de propietario, manager y admin no estorban al resto.
4. **Honestidad desde el día uno.** Una comunidad en formación no finge tamaño ni historia.

## Accessibility & Inclusion

WCAG AA como base: etiquetas en formularios, contraste y uso completo con teclado (exigido en `CLAUDE.md`; las pruebas e2e usan axe). Sin edad mínima: el público puede incluir menores.
