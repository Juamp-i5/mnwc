# Roadmap

> Lista de funciones que pidió Carlos (30 nov 2026). Es la visión, no el alcance decidido: lo decidido vive en `decisiones-tecnicas.md` y manda sobre este archivo. Al construir una función, se decide aquí lo que choque y se pasa allá.

## Choques con lo ya decidido

Resolver antes de construir la función correspondiente.

| Pide el roadmap | Decidido hoy | Dónde |
|---|---|---|
| Fichajes, buscador de duo, mensajes, ladder SoloQ, inhouse | Hechos: fichajes (30 nov 2026), buscador de duo y mensajes (1 dic 2026), ladder SoloQ (2 dic 2026). Inhouse sigue fuera de la v1 | Alcance |
| Varios servidores; lema "la mejor liga amateur del continente" | Resuelto: torneos solo en LAN; la plataforma, para todos los servidores. El lema es aspiración de marca (30 nov 2026) | Alcance |
| Hora local de cada jugador | Resuelto: cada quien ve y captura las fechas en la zona de su dispositivo (30 nov 2026) | Torneos |
| Español, inglés y portugués de Brasil | Interfaz en español | `CLAUDE.md` |
| Sistema de apuestas o predicciones | Riot prohíbe apuestas y azar | Reglas de Riot |
| Un usuario inscribe más de un equipo al mismo torneo | Resuelto: quien administra varios equipos los inscribe, pero juega en uno solo (30 nov 2026) | Reglas de negocio |
| Torneos de low, high o free elo | Sin categorías: solo rango mínimo y máximo | Pregunta 17 |
| Limpiar la caja de notificaciones | Sin borrado manual; 50 más recientes, 90 días | Notificaciones |
| Avatar, nacionalidad, región, idiomas en el perfil | Resuelto: públicos (30 nov 2026) | Pregunta 28 |
| Fecha de nacimiento y celular | Resuelto: opcionales; la fecha es privada por defecto y solo la puede mostrar quien tiene 18 o más; el celular lo ven el dueño y los admins (12 dic 2026) | Perfil del jugador |
| Check-in y apelaciones de partidos | Resuelto: sin check-in, derrota; apelaciones que resuelve un admin (30 nov 2026) | Partidos |
| Scrims con contrapropuesta y calificación 0–10 | Resuelto: con contrapropuesta y calificaciones (30 nov 2026) | Scrims |
| Roles de juego (top, jungla…) y de organización (propietario, manager) | Resuelto: propietario, manager y la etiqueta de capitán (30 nov 2026) | Base de datos |

## Funciones

### Perfil

> Hecho el 30 nov 2026: perfil público con equipos, podios y redes (ver `decisiones-tecnicas.md`). Falta lo demás.

- Personalizar: foto, nick, fecha de nacimiento, celular, cuentas de Riot, usuario de Discord, nacionalidad, región de juego, idiomas.
- Perfiles públicos: equipos a los que pertenece y logros en torneos (podio, campeonato, MVP).
- Conectar redes sociales.
- Verificación de perfil y de cuentas de Riot, opcional, pero posible requisito de algunas funciones.

### Equipos
- Un usuario crea varios equipos.
- Nombre, tag de hasta 4 caracteres, logo (que acepte fondo transparente), redes sociales.
- Servidor o servidores de LoL del equipo.
- Enfoque: competitivo, academia o colegial.
- Roles: top, jungla, mid, adc, support, fill, coach, staff, propietario, manager, capitán.
- Sin límite de miembros; en un torneo, lineup de 10 (5 titulares y 5 suplentes) más el staff.
- Ver y editar tu equipo; que otros lo vean. Expulsar jugadores.

### Torneos
- Oficiales, creados por admins: cover, servidor, formato o formatos, premio, cuota, nombre, nivel (low, high o free elo), cierre de inscripciones, fechas de inicio y fin, calendario de partidos (fecha, hora, mejor de).
- Mínimo de equipos para iniciar; contador de inscritos.
- Detalle: equipos inscritos, bracket con equipos seleccionables, fechas y reglas.
- Un usuario inscribe más de un equipo.
- Check-in cuando dos equipos se enfrentan.
- Apelaciones por resultado o cualquier problema.
- Cuota con pasarela de pago (pendiente).

### Scrims
- Los propietarios publican scrims de sus equipos; otros equipos las agendan.
- Hora en la zona local de cada jugador.
- Fecha y hora de inicio, o una franja (de 5 a 6 pm).
- Número de partidas (1 a 7) o mejor de 1, 3, 5, 7.
- Rango promedio del equipo.
- Opiniones entre equipos de 0 a 10, visibles en el perfil del equipo y en sus scrims.
- Varias scrims por equipo.
- Separadas por región y rango promedio; buscador con filtros de rango, servidor y fecha.
- El solicitante puede proponer cambios; el anfitrión acepta (y con ello la scrim) o rechaza.

### Fichajes
- Equipos buscan jugadores: anuncio con roles buscados (también staff o manager), regiones, rango SoloQ mín–máx, idiomas, descripción con enlaces, roster actual y reputación del equipo.
- Jugadores buscan equipo: perfil publicado con roles en orden de prioridad (o manager/coach), región, idiomas, cuentas, rango SoloQ, nota opcional, contacto y disponibilidad (temprano, tarde, noche; entre semana, fines de semana).
- Filtros; los equipos solicitan al jugador con nota opcional y el jugador acepta o no.

### Buscador de duo

> Hecho el 1 dic 2026, salvo campeones recientes y winrate (clave de producción de Riot). Ver `decisiones-tecnicas.md`.

- Publicación con: nombre, rol, región, cuenta de esa región, rango, roles buscados en el duo, campeones recientes, winrate, nota, antigüedad del anuncio, micrófono.
- Filtros; aplicar con nota opcional y editar la postulación.
- Copiar Riot ID o usuario de Discord.

### En vivo y partidas programadas
- Mostrar en la página cuando los canales de la organización están en vivo, con imagen.
- Franja horizontal de partidas programadas; punto rojo en las que se transmiten mientras están en vivo.

### Organización

> Hecho el 1 dic 2026: calendario de equipos y jugadores con eventos de equipo y disponibilidad por bloques (ver `decisiones-tecnicas.md`). Faltan las herramientas del manager.

- Calendario de equipos y jugadores, conectado con partidos, scrims y eventos del equipo.
- Disponibilidad por bloques de hora (disponible, quizá, ocupado) con notas; zona horaria.
- Herramientas del manager o propietario (después).

### Comunicación

> Hecho el 1 dic 2026: soporte por tickets y mensajes directos, de equipo y de scrim (ver `decisiones-tecnicas.md`). Falta la integración con Discord.

- Soporte por tickets: reseñas, sugerencias, reportes.
- Mensajes entre jugadores, dentro del equipo y entre capitanes rivales.
- Integración con Discord.
- Notificaciones: emparejamiento, partido próximo, fichajes, y todo lo que haya que saber.

### Sitio

> Hechos: ranking y salón de la fama (30 nov 2026), ladder SoloQ en `/soloq` (2 dic 2026; sin "en partida" ni "en vivo") y aviso de Riot en el pie de página. Ver `decisiones-tecnicas.md`.

- Ladder SoloQ de los jugadores registrados, solo con rangos oficiales de Riot (sin MMR propio); mostrar si están en partida o en vivo.
- Redes de la organización: TikTok, Instagram, Discord, YouTube, Kick, Twitch, X.
- Salón de la fama de equipos por podios, filtrable por torneo o región.
- Ranking de equipos: series jugadas, ganadas, perdidas, winrate, podios; ordenable y con búsqueda.
- Sponsors, anuncios de la organización, VODs.
- Inicio llamativo con lo destacado y el lema "la mejor liga amateur del continente".
- Avisos legales; aviso de Riot en el pie de página.

### Por evaluar
Coaches, creador de lineups, mapkit, tier lists, comparador de cooldowns, drafter y preparador de drafts, toolkit, inhouse, sección de esports tipo wiki y estadísticas. Apuestas y predicciones: no, por las reglas de Riot.

## Notas
- Recursos de Riot (íconos, campeones) desde Data Dragon.
- Clave de producción de Riot: Carlos la comparte cuando la tenga; requisito para ladder, campeones recientes, winrate y RSO.
