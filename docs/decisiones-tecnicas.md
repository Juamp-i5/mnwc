# Decisiones técnicas — Mythical Northwest Carnaval

> Fuente de verdad de lo decidido. Empezó como copia de un Project de claude.ai (23 nov 2026), que ya no se usa.

## Alcance de la primera versión (decidido 23 nov 2026)

- Incluye: cuentas y perfiles, equipos, torneos y scrims.
- Fuera de la v1: fichajes, inhouse, ladder SoloQ, buscar duo, mensajes (salvo lo mínimo para torneos/scrims). Después se sumaron fichajes (30 nov 2026), buscador de duo, mensajes (1 dic 2026) y ladder SoloQ (2 dic 2026); inhouse sigue fuera.
- Región inicial: solo LAN para los torneos. La plataforma (perfiles, equipos, scrims) es para toda la comunidad de LoL, de cualquier servidor (30 nov 2026).
- Moneda: USD para inscripciones y premios.
- Pagos: inscripciones cobradas dentro de la plataforma desde la v1 (pasarela integrada).

## Reglas de negocio decididas (doc "Dudas de negocio para Carlos", 23 nov 2026)

- El propietario o un manager pagan la inscripción de todo el equipo (antes, "el capitán"; ver "Roles del equipo").
- Monto de inscripción: depende de cada torneo.
- La comisión de la pasarela la pagan los equipos (se suma a la cuota).
- Un equipo solo queda inscrito cuando paga (pago al inscribirse).
- Los equipos no se pueden dar de baja (sin reembolso por baja).
- Bolsa: cada torneo elige fija o variable. % bolsa/org en bolsa variable: por ver.
- Bolsa fija: el torneo tiene mínimo de equipos; si no se llega, se cancela.
- Reparto: por ahora el 1.º lugar se lleva todo; puede cambiar después (dejar configurable).
- Premio: pago manual por fuera, al propietario del equipo; se sube comprobante. Cuando haya pagos, irá a la cuenta de cobro que registre el equipo.
- Torneos: los crean solo los admins por ahora.
- Un jugador puede estar en varios equipos, pero solo en uno por torneo.
- Edad mínima: 13 años, la que pide Riot para tener cuenta; va en los términos del sitio (`/terminos`, versión mínima que Carlos completa) y se confirma con una casilla al crear el perfil, sin pedir la fecha (supuesto); a quien ya tenía perfil no se le pide (decidido con Carlos, 12 dic 2026). Para cobrar premios en dinero: 18 años o autorización de un tutor (pregunta 2).
- Los equipos llevan logo.
- Al invitar a un jugador a un equipo, le sale una notificación dentro de la plataforma.

Las filas vacías del doc significan "se acepta la propuesta" o "aún sin respuesta"; para diseñar se usará la propuesta como supuesto.

## Stack (aprobado 23 nov 2026)

- Frontend + backend: Next.js con TypeScript
- Base de datos, auth, realtime y storage: Supabase (Postgres)
- Hosting: Vercel (web) + Supabase (datos)
- Bot de Discord (después): discord.js
- Pagos: Stripe (decidido 26 nov 2026). Cobra en USD con tarjeta en todos los países de LAN; Mercado Pago cobra en la moneda de cada país y no cubre Centroamérica, y PayPal dio problemas al equipo. No se integra hasta resolver las preguntas 1 y 2.
- Brackets: propios, sin brackets-manager.js (decidido 26 nov 2026). Ver "Brackets" abajo.

### Despliegue (decidido 24 nov 2026)

- Al hacer merge a `main`, el trabajo `migraciones` del CI aplica las pendientes al remoto, después de `ci` y `base-datos`. No espera a `e2e`, que ya pasó en el PR. No hay otro paso de confirmación: el merge lo es.
- Usa el secreto de GitHub `SUPABASE_DB_URL`: la conexión *Session pooler* de MNWC, porque GitHub no tiene IPv6. No usa un token de la cuenta.
- Vercel no debe publicar hasta que termine ese trabajo (Deployment Checks).

## Login (aprobado 23 nov 2026)

- Entrar con Discord y Google (proveedores integrados de Supabase), sin correo y contraseña. Facebook después.
- Al entrar se vuelve a la página de la que venía; si no había, al inicio, no a Editar perfil (decidido por Juamp, 14 dic 2026).
- Riot = cuenta vinculada, no método de login al inicio.
- Prototipo con clave personal de Riot; verificación de Riot ID con ícono de invocador. El navegador comprueba solo a los 6 minutos, desde cualquier página del sitio, y reintenta una vez un minuto después; el jugador deja el ícono puesto hasta que se le avisa si quedó vinculada o no. Con el sitio cerrado no se comprueba y vence a los 10 minutos. 30 segundos de espera entre búsquedas (24 nov 2026).
- Con el prototipo, solicitar clave de producción + RSO en el Developer Portal.
- Producción ya está desplegada en Vercel para respaldar esa solicitud; todavía no se abre al público ni se anuncia hasta tener la clave (12 dic 2026).
- Conectar RSO a Supabase como proveedor OAuth/OIDC personalizado.

## Notificaciones (decidido 24 nov 2026)

- Se avisa: cuenta de Riot vinculada, cuenta que no se pudo vincular, invitación a un equipo, inscripción a un torneo y cambios de una scrim (26 nov 2026).
- Las crea la base en la misma transacción que el hecho. El vencimiento de una verificación lo cierra `pg_cron` cada minuto.
- Campana con contador que lleva a `/notificaciones`; sustituye al contador de Equipos. Las invitaciones se responden en `/equipos`.
- Se actualizan al navegar y al volver a la pestaña; sin Realtime por ahora.
- Se marcan al abrirlas, al resolver la invitación o todas juntas. Sin borrado manual: se muestran las 50 más recientes y duran 90 días.
- Fuera de la v1: avisos del navegador y por correo.

## Torneos (decidido 24 nov 2026)

- Se puede guardar un torneo con cuota, pero no publicarlo hasta que haya pagos.
- Mínimo de equipos obligatorio, de 4 o más (supuesto de la pregunta 32). Bolsa variable de 70 % o más; bolsa fija de 70 % o más de cuota × cupo.
- Las fechas se guardan en UTC y se capturan y muestran en la zona horaria del dispositivo de cada quien, con la zona escrita (por ejemplo, "18:00 (tu hora, GMT-6)"). Antes de que el navegador la conozca se ve la del centro de México (30 nov 2026).
- Publicado, se edita todo mientras no haya inscripciones. No vuelve a borrador ni se borra; se cancela con un motivo que solo queda en la auditoría.
- Inscripciones: el capitán inscribe sin que el jugador acepte; se le avisa y un admin puede liberarlo. Un equipo inscrito no se disuelve hasta que el torneo termine o se cancele; salir sí se puede. El rango guardado se acepta aunque sea viejo y se muestra su fecha. Un suplente que no cumple no impide inscribir: queda fuera y el capitán lo ve antes de confirmar.

## Scrims (decidido 26 nov 2026)

- Las publica el capitán de un equipo; otro capitán la acepta y el anfitrión la confirma o la rechaza. Las disponibles son públicas.
- Contacto (pregunta 27): confirmada la scrim, cada capitán ve el usuario de Discord del otro, tomado de su login con Discord. Si entró con Google, solo se muestra su nombre de usuario. Además, el jugador puede mostrarlo en su perfil (ver "Discord en el perfil").
- Nadie la marca como jugada: pasa sola a jugada 3 horas después del inicio; hasta entonces se puede cancelar. Si nadie la confirmó antes de la hora, se cancela sola.
- Se avisa al otro capitán cuando la aceptan, la confirman, la rechazan o la cancelan.

## Perfil público (30 nov 2026)

- `/jugadores/<usuario>` es pública y muestra el Riot ID con su rango, los equipos actuales, los podios en torneos finalizados (1.º a 3.º) y las redes del jugador.
- Redes: Twitch, YouTube, Kick, X, TikTok e Instagram. Se guarda el usuario, no el enlace; la app arma la URL, así que nadie puede enlazar a otro sitio. Al eliminar la cuenta se borran.
- Foto, nacionalidad, servidor principal e idiomas son públicos. Fecha de nacimiento y celular son opcionales y van en `perfiles_privados` (ver "Perfil del jugador"). Sin MVP (no hay de dónde sacarlo). El usuario de Discord sale solo si el jugador lo elige (ver "Discord en el perfil").

## Servidores (decidido con Carlos, 30 nov 2026)

- Perfiles, cuentas de Riot, equipos y scrims son de cualquier servidor: LAN, LAS, NA, BR, EUW, EUNE, TR, ME, KR, JP, OCE, SEA, TW, VN y RU (tabla `servidores`). Los torneos siguen solo en LAN.
- La cuenta de Riot se verifica en su servidor (el ícono y el rango se piden a la plataforma de ese servidor; la cuenta se busca en `americas`, que encuentra cuentas de todos).
- Cada jugador vincula una cuenta de Riot por servidor, no dos del mismo, para que un torneo sepa con cuál entra (pregunta 15, decidido 30 nov 2026).
- Cada equipo juega en uno o más servidores; empieza en LAN y los cambia el propietario o un manager. La página del equipo muestra, por servidor, cuántos titulares tienen cuenta ahí. Una scrim se busca en uno o más de los servidores del anfitrión (sin elegir, en todos). La acepta cualquier equipo, juegue o no en ese servidor: se ponen de acuerdo con las cuentas. Si se busca en varios, quien acepta elige en cuál se juega; al rechazarla vuelve a buscarse en todos.
- En un torneo, cada jugador entra con su cuenta del servidor del torneo; sin ella queda fuera al inscribir. Cuando haya torneos en otros servidores, el mismo equipo podrá inscribirse en cada uno si tiene los titulares con cuenta ahí.

## Roles del equipo (decidido con Carlos, 30 nov 2026)

- **Propietario:** uno por equipo; al crearlo, quien lo crea. Hace todo y es el único que disuelve el equipo o pasa la propiedad. Puede jugar (titular o suplente) o no (staff).
- **Manager:** los que nombre el propietario o otro manager. Invita, expulsa, cambia roles, inscribe, reporta, publica y acepta scrims, edita los datos y nombra o quita managers. Nunca toca al propietario.
- **Capitán:** etiqueta de quién dirige en partida, sin poderes de administración; sí reporta resultados.
- Donde este documento dice "el capitán" para administrar, inscribir o scrims, desde ahora es el propietario o un manager. Avisos y contacto de scrims y partidos van al propietario.
- Un jugador sigue entrando a un torneo con un solo equipo. Quien administra varios equipos puede inscribirlos todos en el mismo torneo, siempre que no juegue en más de uno (por ejemplo, como staff).
- Los capitanes que había se volvieron propietarios.

## Perfil del jugador (decidido con Carlos, 1 y 2 dic 2026)

- Diseño A: banner con foto, nombre y una línea con nacionalidad · equipo principal · rol principal · fecha de nacimiento y edad; debajo, las redes (solo el ícono, separadas por «·»). Servidor, idiomas, roles y disponibilidad van en la sección "Datos", que se queda.
- Fecha de nacimiento y edad: ocultas por defecto; el jugador las muestra con una casilla en `/perfil`, solo si tiene 18 años o más (decidido con Carlos, 12 dic 2026). El celular nunca es público: lo ven el jugador y los admins (supuesto: como el correo); el admin lo ve junto al correo en los tickets de soporte. Al activar la regla se apagó la fecha pública de quien tenía menos de 18. La edad se calcula con el día de hoy en la zona del sitio.
- Supuestos: el equipo principal es el primero donde juega (titular o suplente) o, si no juega en ninguno, el primero al que entró, mientras no haya forma de elegirlo. El rol principal es el primero de su ficha de fichajes o, sin ficha, su rol en el equipo principal.

## Ladder de SoloQ y verificación de cuentas (2 dic 2026)

- `/soloq` (pública, "SoloQ" en el menú): las cuentas clasificadas de los jugadores, por servidor, ordenadas por rango oficial de Riot y LP (sin MMR propio), con victorias, derrotas, % de victorias y fecha de actualización. Muestra los 100 mejores. La posición la calcula la vista `ladder_soloq`.
- El rango, los LP, las victorias y las derrotas se guardan al vincular la cuenta y cuando el jugador pide "Actualizar rango" en Cuentas de Riot, como mucho cada 10 minutos por cuenta (límite de la clave personal: 100 consultas cada 2 minutos). Ese límite se revisa de forma atómica: la base aparta el turno antes de consultar a Riot; si Riot falla, lo devuelve con un minuto de espera (con 429 no lo devuelve, porque la clave ya está saturada). Mientras no haya clave de producción hay además un límite global para todo el sitio (decidido con Carlos, 12 dic 2026). Supuesto: 10 actualizaciones en cualquier lapso de 2 minutos (ventana deslizante) y como mucho 2 por segundo (la clave también limita a 20 consultas por segundo) en todo el sitio (unas 70 consultas de las 100 de la clave; el resto queda para vincular cuentas); se cambia en `privado.apartar_actualizacion_rango`. Solo el servidor los escribe (`actualizar_rango_riot`).
- Pendiente: "en partida" (consultar a cada jugador en cada visita agota la clave personal) y una actualización automática periódica, que conviene con la clave de producción.
- Duo (2 dic 2026, inspirado en el ejemplo de Carlos): los anuncios van en una tabla con jugador (Riot ID, micrófono), rol, rango, roles que busca, campeones recientes con su % de victorias, barra de victorias y derrotas de SoloQ con su % y la racha (desde 2 seguidas), KDA promedio y su proporción, nota, antigüedad y "Postularme" (abre una ventana con la nota). Sin OpScore ni insignias MVP, que son de op.gg. Campeones, KDA y racha salen de sus últimas 5 partidas de SoloQ (Match-v5, una consulta por partida; eran 10 y se bajó a 5 para cuidar la clave personal, decidido con Carlos el 12 dic 2026), leídas al vincular y al actualizar el rango, y se guardan en `cuentas_riot.partidas_recientes`. Íconos de Data Dragon (`lib/riot/champions.ts`).
- Verificación: se queda el ícono de invocador mientras no haya RSO. Carlos pide la clave de producción con RSO en el Developer Portal; cuando llegue, "Vincular con Riot" reemplaza al ícono (decidido con Carlos, 2 dic 2026).

## Correo de la cuenta (decidido con Carlos, 2 dic 2026)

- El correo del perfil es el de la cuenta: el de Google o Discord con que entró. Se ve en Editar perfil, con el proveedor del que viene; no se escribe a mano.
- Es privado: solo lo ven el jugador y los admins (en los tickets de soporte, con `correo_de_perfil`).
- No sirve para entrar: solo se entra con Discord o Google. El inicio con un enlace al correo se quitó (decidido por Juamp, 14 dic 2026); el proveedor Email de Supabase no se activa en producción.

## Contratos al fichar (decidido con Carlos, 1 dic 2026)

- Al invitar (por nombre o desde Fichajes), el equipo puede proponer un contrato hasta una fecha (incluida) o por un número de torneos (1 a 20), no los dos. El jugador lo ve en la invitación; al aceptar, empieza.
- Son públicos y solo informativos: se ven en el roster (columna "Contrato") y en el perfil del jugador. El jugador puede salir cuando quiera.
- Al dejar el equipo, el contrato se cierra con el motivo y si fue antes de cumplirse; el perfil lo muestra en "Contratos anteriores".
- Supuestos: los torneos que cuentan son los finalizados que jugó con ese equipo desde que firmó (vista `contratos_con_torneos`; se calcula, no se guarda). Motivos: salió él, lo retiraron o el equipo se disolvió; solo el primero se muestra como "salió antes". Las invitaciones por enlace no llevan contrato. Un cambio de rol no lo cierra.

## Perfil del equipo (decidido con Carlos, 2 dic 2026)

- Diseño A: tarjeta con logo, tag, nombre, servidores · enfoque, redes y la reputación en scrims; pestañas Roster y Reputación (`?vista=reputacion`, la calificación promedio y las reseñas). Sin KDA ni estadísticas de partidas.
- El roster es una tabla: jugador (foto, bandera, nombre y cargos), rol, lugar (titular, suplente, staff, sin asignar) y rango de SoloQ (el de su cuenta en el primer servidor del equipo o, sin ella, su mejor rango). Arriba, cuántos titulares tienen cuenta en cada servidor.
- El propietario o un manager cambian el nombre del equipo en Editar equipo (2 dic 2026). Se puede cambiar en cualquier momento, también con un torneo en curso; podios y ranking muestran el nombre actual (decidido con Carlos, 12 dic 2026). Supuesto: la dirección (`/equipos/<slug>`) no cambia, para no romper enlaces compartidos; el nombre sigue sin repetirse entre equipos activos.
- Administrar el equipo va en su propia página, `/equipos/<slug>/editar`, con el botón "Editar equipo" que solo ven el propietario y los managers: miembros (lugar, rol, capitán, managers, retirar, pasar la propiedad), invitaciones, enlace, datos, logo y disolver. Arriba van logo, nombre y tag, como en Editar perfil, con un solo guardado; el anuncio de Fichajes se maneja desde Fichajes (decidido por Juamp, 14 dic 2026). Quien no administra y la abre vuelve a la página del equipo.
- Fuera por ahora: la pestaña "Torneos" del ejemplo (solo tendría estadísticas) y la fecha de entrada al equipo (cada cambio de rol abre una fila nueva, así que hoy sería la del último cambio).

## Invitaciones por enlace (decidido con Carlos, 1 dic 2026)

- El propietario o un manager crean en "Administrar equipo" un enlace que se comparte (`/invitacion/<código>`), sin elegir tipo ni rol. Sirve para 20 entradas como máximo y quien lo crea elige cuándo caduca (decidido con Carlos, 12 dic 2026). Supuesto: 1 día, 7 días, 30 días o sin caducidad; 7 días por defecto. Cada entrada queda registrada (`entradas_enlaces_invitacion`) y se cuentan; supuestos: quien entra, sale y vuelve con el mismo enlace cuenta dos veces, y los enlaces creados antes de la regla quedan sin caducidad y cuentan desde el 14 dic 2026.
- Quien entra con él queda **sin asignar** y ve lo mismo que cualquier miembro (chat, calendario, disponibilidad); Carlos prefirió el límite de 20 entradas a restringirle el acceso. Está en el equipo, pero no cuenta como titular ni suplente (inscripciones, cuentas por servidor ni rango) hasta que el propietario o un manager le asignen tipo y rol.
- Supuestos: hay uno activo por equipo y crear otro desactiva el anterior; también se puede desactivar. La invitación por nombre de usuario se queda; si alguien con una invitación pendiente entra por el enlace, la invitación se cancela. Por ahora no se avisa al propietario cuando alguien entra: lo ve en el roster.

## Ranking y salón de la fama (30 nov 2026)

- `/ranking` (series jugadas, ganadas y perdidas, % de victorias y podios; se ordena por columna y se busca por nombre) y `/salon-de-la-fama` (equipos con podio, por campeonatos; filtrable por torneo) son públicas.
- Salen de la vista `estadisticas_equipos`, que lo calcula de partidos e inscripciones: no se guarda nada aparte.
- Supuestos: una serie es un partido confirmado (el bye no cuenta; el ganado por ausencia sí). Cuentan los torneos en curso y finalizados; los cancelados no. Los podios salen solo de torneos finalizados.
- Sin filtro por región mientras solo exista LAN.

## Datos del equipo (30 nov 2026)

- El capitán pone un tag de 2 a 4 letras o números (se guarda en mayúsculas y no se repite entre equipos activos), el enfoque (competitivo, academia o colegial) y las redes del equipo, igual que las del perfil.
- Pendiente: servidores además de LAN (ver "Alcance").

## Scrims completas (roadmap de Carlos, 30 nov 2026)

- Formatos: mejor de 1, 3, 5 o 7, o de 2 a 7 partidas. Horario con franja opcional ("de 5 a 6 pm"), de hasta 12 horas.
- Contrapropuesta: quien acepta puede proponer otro inicio, fin o formato. El anfitrión la confirma (y se aplica) o la rechaza (vuelve a estar disponible tal como estaba). Esto cambia la regla anterior "publica, acepta, confirma".
- Calificaciones: después de jugarla, el propietario o un manager de cada equipo califica al otro de 0 a 10, una vez, con comentario opcional. Son públicas; el promedio sale de la vista `calificaciones_equipos`.
- Rango promedio de un equipo: el de sus titulares, con la cuenta de cada uno en el servidor de la scrim o, si no tiene, su mejor rango. Se calcula, no se guarda.
- La lista de scrims se filtra por servidor, día (en la zona de quien busca) y rango promedio del anfitrión.

## Torneos completos, parte 1 (30 nov 2026)

- Portada: imagen pública que sube un admin (bucket `portadas`, hasta 2 MB).
- Fecha de fin opcional, solo informativa.
- Calendario: un admin pone fecha y hora a cada partido (`programado_en`, auditado). Sale en el calendario del torneo, en la llave y en el partido. Si un partido está programado, el plazo para empezar y reportar cuenta desde esa hora y no desde que quedó listo.
- En la llave, cada equipo lleva a su página.
- Check-in (decidido con Carlos, 30 nov 2026): cada equipo hace check-in para cada partido; quien no lo hace, pierde por ausencia (W.O.). Abre 30 minutos antes de la hora del partido (la programada o, si no tiene, cuando quedó listo) y cierra 15 minutos después: los 15 minutos para empezar. Lo hace el propietario, un manager o el capitán; reportar el resultado también cuenta como check-in. Una tarea de cada minuto lo cierra; si ningún equipo lo hizo, el partido pasa a revisión de un admin. El W.O. automático solo se da si el partido tenía hora programada; sin hora, al cerrar el check-in pasa a revisión de un admin (decidido con Carlos, 12 dic 2026).
- Apelaciones: el propietario, un manager o el capitán de uno de los dos equipos apela un partido (por el resultado o por otro problema) mientras el torneo está en curso; una abierta a la vez por equipo y partido. Un admin la acepta o la rechaza, siempre con respuesta y auditada. Si aceptarla cambia el resultado, lo corrige con "Corregir resultado". La ven los dos equipos y los admins; se avisa a los admins al abrirla y a quien apeló al resolverla.

## Buscador de duo (1 dic 2026)

- Antes fuera de la v1; Carlos pidió construirlo. Página pública `/duo` con filtros de servidor, rol que juega, rol que busca, rango y micrófono.
- Un anuncio por cuenta de Riot, así que uno por servidor: rol, roles buscados, micrófono y nota. El rango y el Riot ID salen de la cuenta; el Riot ID se puede copiar.
- Supuesto: el anuncio vence a los 7 días de publicarlo y volver a publicarlo lo renueva. Así la lista no se llena de anuncios viejos.
- Otro jugador se postula con una nota opcional, que puede editar o retirar mientras esté pendiente. Quien publicó acepta o rechaza, y los dos reciben aviso. Si alguien retira su postulación y vuelve a postularse el mismo día, no se avisa otra vez (decidido con Carlos, 12 dic 2026). Supuesto: el día se cuenta en la hora del centro de México, la zona del sitio.
- Aceptada la postulación, cada uno ve el usuario, el Riot ID en ese servidor y el Discord del otro, como en las scrims confirmadas.
- Los anuncios no se borran: se retiran, y así las postulaciones y sus avisos conservan su anuncio. Desvincular la cuenta retira su anuncio; eliminar la cuenta además borra las notas.
- Campeones recientes y winrate: hechos el 2 dic 2026 (ver "Ladder de SoloQ y verificación de cuentas").

## Calendario (1 dic 2026)

- `/calendario`: la semana (de lunes a domingo) de cada jugador, con los partidos programados, las scrims tomadas o confirmadas y los eventos de todos sus equipos, en la hora de su dispositivo. `/equipos/[slug]/calendario`: lo mismo de un equipo; solo lo ven sus miembros.
- Eventos de equipo (`eventos_equipos`): de una sola vez (supuesto: sin repetición), con título, inicio, duración de hasta 12 horas y nota. Los crea y borra el propietario o un manager; no se crean eventos que ya terminaron.
- Los miembros activos ven las scrims de su equipo (fecha, formato, rival) para su calendario; el Discord del rival sigue siendo solo para quien administra.

## Disponibilidad (1 dic 2026)

- Cada jugador marca bloques de hasta 24 horas como disponible, quizás u ocupado, con nota opcional, desde `/calendario`. Sus bloques no se enciman (restricción de exclusión en la base); para cambiar uno, se borra y se vuelve a marcar.
- Supuesto: no es pública. La ven el dueño y sus compañeros de algún equipo activo, en la tabla «Disponibilidad del equipo» del calendario del equipo. Al eliminar la cuenta, sus bloques se borran.

## Soporte (1 dic 2026)

- `/soporte`: cualquier jugador abre un ticket (reseña, sugerencia o reporte) con asunto y mensaje; en un reporte puede señalar a un jugador o equipo. Es una conversación privada entre quien lo abrió y los admins; los admins ven todos y los filtran por estado.
- Estado: abierto (espera a un admin), respondido (espera al jugador) y cerrado. Solo un admin cierra; cerrado no recibe mensajes. Los mensajes no se editan ni se borran.
- Avisos: a los admins cuando llega un ticket; al jugador cuando un admin responde o cierra.
- Supuesto: sin archivos adjuntos.

## Mensajes (1 dic 2026)

- `/mensajes`: tus conversaciones a la izquierda y la abierta a la derecha. Tres tipos: directa entre dos jugadores (botón «Enviar mensaje» en su perfil), del equipo (la ven sus miembros activos; botón «Chat del equipo») y de la scrim tomada, confirmada o jugada (entre quienes administran a los dos equipos; botón «Chat con el rival»).
- Cualquier jugador le escribe a cualquier otro. Cada jugador elige en su perfil si acepta mensajes directos de todos o solo de quienes ya tienen relación con él: compañeros de equipo, una scrim, un duo aceptado o una invitación (decidido con Carlos, 12 dic 2026). Supuestos: de todos por defecto; se elige en `/perfil` («Mensajes»); relación es estar hoy en el mismo equipo, administrar los dos equipos de una scrim confirmada o jugada, un duo aceptado, o una invitación a un equipo que tú mandaste o que aceptaste (invitar a alguien o tomar su scrim sin que la confirme no da permiso de escribirle: cualquiera podría invitar y cancelar, o tomar y soltar; para coordinar antes de confirmar está el chat de la scrim); también vale para una conversación que ya existía, salvo para contestarle a quien ya te escribió en ella. La preferencia es privada (`preferencias_mensajes`, solo la lee su dueño).
- «Reportar conversación» abre un ticket de Soporte con la conversación adjunta; solo así un admin la lee (decidido con Carlos, 12 dic 2026). Supuestos: el admin ve los mensajes hasta el momento del reporte, como mucho los últimos 200 (`tickets_soporte.reporta_hasta_mensaje_id`, función `conversacion_reportada`); en una directa, el ticket marca al otro jugador como reportado, salvo que haya borrado su cuenta; una conversación sin mensajes no se reporta; solo la reporta quien sigue en ella (#131).
- No se le escribe a una cuenta anonimizada (decidido con Carlos, 12 dic 2026).
- Bloquear: si uno bloquea al otro, ninguno de los dos le escribe al otro.
- Los mensajes no se editan ni se borran. Límite de 20 mensajes por minuto por jugador.
- Sin aviso por mensaje: el encabezado cuenta las conversaciones sin leer y la conversación abierta se actualiza sola cada 5 segundos. Supuesto: sin tiempo real (Supabase Realtime) por ahora.

## Discord en el perfil (decidido con Carlos, 1 dic 2026)

- El usuario de Discord vinculado se ve en Redes del perfil público solo si el jugador marca «Mostrar mi Discord en mi perfil» (apagada por defecto), y solo para usuarios con sesión, nunca para anónimos; se copia al picarle (decidido con Carlos, 12 dic 2026). El contacto en scrims confirmadas y duos aceptados funciona como antes, sin depender de la casilla.
- Sale de la identidad de Discord (al entrar con Discord o al pulsar «Vincular Discord» en Editar perfil): lo confirma Discord y no se escribe a mano. Se puede desvincular solo si la cuenta tiene otra forma de entrar.
- Requiere activar la vinculación manual de cuentas en Supabase (Auth › «Allow manual linking»; `enable_manual_linking` en `supabase/config.toml`).

## Moderación (decidido con Carlos, 12 dic 2026)

- Un admin puede quitar la foto de perfil de un jugador (como ya puede con los logos) y ocultar el comentario de una calificación de scrim. Las dos acciones quedan auditadas.
- Implementado: `quitar_foto_perfil` y `ocultar_comentario_resena`, con motivo obligatorio. Los botones se ven solo para admins, en el perfil del jugador y en la pestaña Reputación del equipo. Supuestos: el archivo de la foto se borra y el jugador puede subir otra; el comentario oculto deja de ser público (el original queda en la auditoría), el puntaje se conserva y la reseña dice «Un admin ocultó el comentario».

## Redes flexibles (decidido con Carlos, 1 dic 2026)

- Catálogo de 28 redes, agrupadas en globales, China, Corea y Japón, y otras. Vive en `lib/profile/social-networks.ts`; la base solo acepta sus códigos (`redes_perfiles_red_ck`, `redes_equipos_red_ck`). Agregar una red: una línea ahí y otra en esos CHECK.
- Cada perfil o equipo muestra solo las que agrega, hasta 8 (lo revisa también la base).
- Las redes sin página de perfil (WeChat, QQ, LINE, KakaoTalk, Douyin, Xiaohongshu, Kuaishou) se copian al picarles, como Discord.
- Logos de Simple Icons; Douyin usa el de TikTok (misma marca). Huya, DouYu, SOOP, CHZZK y Trovo salen con su inicial hasta tener su logo oficial.

## Fichajes (30 nov 2026)

- Antes fuera de la v1; Carlos pidió construirlo. Página pública `/fichajes` con dos vistas: equipos que buscan jugadores y jugadores que buscan equipo, con filtros de rol, servidor, idioma y rango.
- Anuncio de equipo (uno por equipo): lo publica o retira el propietario o un manager. Roles buscados (de juego, coach, staff o manager), servidores, rango de SoloQ, idiomas y descripción con enlaces (solo http y https). Muestra el roster y la calificación del equipo. Se borra si el equipo se disuelve.
- Ficha de jugador (una por jugador): roles en orden de prioridad (hasta tres), servidores, disponibilidad y nota. El rango, las cuentas y los idiomas salen de su perfil; el contacto, de su perfil público. Se borra si elimina su cuenta.
- Para fichar, el equipo lo invita desde su ficha como cualquier invitación, ahora con una nota opcional; el jugador la acepta o la rechaza en "Equipos".
- Secciones separadas (2 dic 2026, pedido de Carlos): barra lateral con «Equipos» y «Jugadores», cada una con su propio botón para publicar. «Crear anuncio» lleva a `/fichajes/anuncio` (anuncio del equipo) y «Publicar mi ficha» a `/fichajes/ficha`; las dos piden sesión.
- Campeones recientes y winrate: hechos el 2 dic 2026 (ver "Ladder de SoloQ y verificación de cuentas").
- Postulaciones (14 dic 2026, pedido de Juamp): cada rol del anuncio tiene «Postularme», con una nota opcional. Le avisa al propietario y a los managers, que la aceptan (eligiendo tipo y rol; el coach se propone como staff) o la rechazan en Editar equipo. El jugador la ve y la retira en Mis equipos. Una pendiente por jugador y equipo; se cierra sola si entra por otra vía, si el equipo retira el anuncio o se disuelve. Supuestos por confirmar con Carlos: al aceptar entra directo, sin contrato ni segundo paso; tras un rechazo espera 7 días para volver a postularse a ese equipo.

## Brackets (decidido 26 nov 2026)

Se evaluó brackets-manager.js 1.11.1 (MIT). Trae eliminación directa, doble y round robin por grupos, pero no suizo ni play-ins. Corre solo en Node, sin transacciones ni bloqueos, y guarda en su propio modelo de seis tablas. Usarlo obligaba a mantener una capa de traducción a nuestras tablas atada a su modelo interno, y aun así suizo y play-ins serían propios: dos sistemas y una dependencia de un solo autor.

Por eso las llaves son propias, con un solo modelo para los seis formatos:

- La llave o la ronda se genera con funciones puras de TypeScript, probadas, y la guarda una función de la base que valida su estructura.
- Cada partido sabe a qué partido y lado pasan el ganador y el perdedor. Avanzar es un UPDATE en la misma transacción que confirma el resultado, con bloqueos, RLS y auditoría como el resto (D5, D10).
- Suizo genera una ronda a la vez; play-ins son una etapa previa que siembra la siguiente.

## Partidos (decidido 26 nov 2026)

- Desde que el partido está listo hay 15 minutos para empezar y 1 hora por partida del mejor de; después, 10 minutos para reportar quién ganó.
- En formato de grupos, el admin fija al crear el torneo cuántos equipos van por grupo y cuántos pasan; se puede editar hasta la primera inscripción.
- Reportan los dos capitanes. Si coinciden, se confirma; si no coinciden o vence el plazo, se avisa a un admin, que decide. Nada se confirma solo.

## Reglas de Riot (revisadas 24 nov 2026)

De las [políticas generales](https://developer.riotgames.com/policies/general) (29 may 2025):

- Se puede cobrar inscripción si el producto está registrado y su estado es *Approved* o *Acknowledged*.
- Al menos 70 % de las inscripciones va a la bolsa: bolsa variable de 7000 puntos base o más; la fija tampoco puede quedar debajo.
- Cada torneo tiene al menos 20 participantes: 4 equipos de 5, si cuentan jugadores.
- Sin apuestas ni azar, y las condiciones para ganar son claras y justas.
- Debe haber un nivel gratis.
- El sitio debe mostrar, a la vista, el aviso legal de Riot ("isn't endorsed by Riot Games…").

De la [documentación del portal](https://developer.riotgames.com/docs/portal) y la [de LoL](https://developer.riotgames.com/docs/lol):

- La clave personal es para el desarrollador o una comunidad pequeña y privada; no permite alfa ni beta pública. Por eso `RIOT_API_KEY` no se pone en Vercel hasta tener clave de producción.
- Límite de la clave personal: 20 consultas por segundo y 100 cada 2 minutos.
- RSO exige clave de producción.
- La clave no va en el código.

**Por preguntar a Riot:** si la comisión cuenta como inscripción, qué reglas aplican en Latinoamérica y si el `puuid` cambia entre claves.
