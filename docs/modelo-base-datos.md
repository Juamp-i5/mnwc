# Modelo de base de datos

> Estado: decisiones y fase 1 **aprobadas** (23 nov 2026). De la fase 2, **torneos, premios_torneo, inscripciones e inscripciones_jugadores aprobados** (24 nov 2026) y **pagos_premios** (27 nov 2026); pagos y reembolsos se revisan antes de escribir su SQL. Fase 3 (scrims) **escrita** el 26 nov 2026, pendiente de aprobar en el PR. Fase 4 **aprobada** el 26 nov 2026 (D19–D23).
> **[S#]** = supuesto de `preguntas-abiertas.md`. Si cambia la respuesta, cambia lo marcado.

## 1. Alcance

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Perfiles, roles de plataforma, cuentas de Riot, equipos y roster | Aprobada |
| 2 | Torneos, inscripciones, pagos, reembolsos y premios | Torneos e inscripciones gratis, hecho. Lo demás, lista para revisar; no se cobra hasta resolver [S1] y [S2] |
| 3 | Scrims | Hecho; pendiente de aprobar (D18) |
| 4 | Etapas, partidos, reportes y revisiones; iniciar y finalizar torneos | Aprobada (D19–D23) |

Sin tabla en la v1: fichajes, inhouse, ladder, buscar dúo y mensajes (fuera de alcance); sanciones y ranking (sin requisito escrito).

## 2. Decisiones

### D1. Llaves `bigint identity`; `uuid` solo en `perfiles`
Hay una sola base, así que no hacen falta ids distribuidos. `bigint` ocupa la mitad que un uuid y se indexa en orden. Postgres 17 no trae UUIDv7 nativo y el v4 fragmenta índices. Las URLs públicas usan `slug`. Un id adivinable no da acceso: eso lo decide RLS.

### D2. El roster del equipo y el del torneo son tablas distintas
`jugadores_equipos` es el roster vivo. `inscripciones_jugadores` es la foto al inscribirse. Así el capitán cambia su equipo sin alterar un torneo ya pagado [S10] y el historial refleja quién participó.

### D3. Los cambios de roster cierran una fila y abren otra
Cambiar de rol o salir pone `salida_en` y, si aplica, inserta otra fila. Los índices únicos parciales miran solo las filas abiertas, y el historial sale gratis, sin otra tabla de eventos.

### D4. "Un jugador, un equipo por torneo" lo garantiza un índice, no el código
Dos solicitudes simultáneas pueden pasar la misma validación en la app; un índice único no lo permite. Hay dos, sobre filas sin `retirado_en`:
- `(torneo_id, jugador_id)`: la misma persona.
- `(torneo_id, cuenta_riot_id)`: la misma cuenta de Riot usada desde dos perfiles.

`torneo_id` se repite en `inscripciones_jugadores` porque un índice no cruza tablas. La FK compuesta `(inscripcion_id, torneo_id)` impide que se contradigan.

### D5. El cupo se protege bloqueando la fila del torneo
Ocupan lugar las inscripciones confirmadas y las pendientes sin vencer. Toda función que cambia el cupo bloquea el torneo, marca las vencidas, cuenta y decide. No depende de una tarea programada: una reserva vencida se libera en cuanto alguien la necesita. Orden de bloqueo, para evitar deadlocks: **perfil propio → torneo → equipo → invitación o inscripción → pago**. Nunca se llama a la pasarela con un bloqueo abierto.

### D6. Puede haber varios pagos confirmados por inscripción
Con dos pestañas abiertas se puede cobrar dos veces. Prohibirlo en la base haría fallar el webhook y el cobro real quedaría sin registrar. Se registra todo lo cobrado: el primero válido confirma y cualquier otro genera un reembolso. Solo el pago *abierto* es único por inscripción.

### D7. El webhook guarda primero y procesa después
1. Se verifica la firma y se guarda el evento, único por `(pasarela, evento_id)`.
2. Se bloquea el evento; si ya tiene `procesado_en`, no hace nada.
3. Se aplica el efecto y se marca procesado en la misma transacción.

Si el paso 3 falla, el evento queda pendiente y se reintenta. La confirmación exige que monto y moneda coincidan con el pago; si no, queda para revisión de un admin.

### D8. Los reembolsos son una cola además de un registro
Se insertan como `pendiente` en la misma transacción que los causa. El servidor llama después a la pasarela con `clave_idempotencia`, así que un reintento no devuelve dos veces. La suma de reembolsos no fallidos no supera el total: la función bloquea el pago y la valida.

### D9. Bolsa y reparto en puntos base, con redondeo definido
Los porcentajes son enteros en puntos base (10000 = 100 %). La bolsa variable se calcula sobre la **cuota** de las inscripciones confirmadas, sin la comisión, y no se guarda mientras cambia. El monto se fija en `pagos_premios` al finalizar. Los centavos sobrantes van al 1.º lugar. Hoy `premios_torneo` lleva una fila: lugar 1, 10000. Se usa solo porcentaje, porque un monto fijo no funciona con bolsa variable.

### D10. Las escrituras sensibles pasan por funciones en dos capas
El cliente no tiene INSERT, UPDATE ni DELETE en torneos, inscripciones, pagos, premios, scrims ni roster.
- `public.inscribir_equipo(...)`: `SECURITY INVOKER`, es la puerta de la API.
- `privado.inscribir_equipo(...)`: `SECURITY DEFINER`, verifica a `auth.uid()` y escribe.

Una función `SECURITY DEFINER` en `public` sería un endpoint con privilegios elevados; Supabase recomienda dejarlas en un schema no expuesto.

### D11. Las cuentas se anonimizan, no se borran [S11]
`perfiles.id` apunta a `auth.users.id` sin cascada, así que Postgres impide borrar a un usuario con perfil. Se usa la baja lógica de Supabase Auth y se limpian los datos personales del perfil. Borrar desde el panel de Supabase fallará, a propósito.

### D12. El perfil lo crea la app al primer ingreso, no un trigger en `auth.users`
El usuario debe elegir `nombre_usuario`, y un trigger que falla bloquea el registro. Sin perfil no se puede hacer nada, porque todas las FK apuntan a `perfiles`.

### D13. GRANT explícitos en todo
Desde el 30 oct 2026 Supabase aplica a los proyectos existentes el cambio por el que las tablas nuevas de `public` no se exponen solas; en local el CLI aún las expone. Se propone `auto_expose_new_tables = false` en `supabase/config.toml` para que local y remoto se comporten igual.

### D14. Una verificación de Riot pendiente por perfil, en `privado`
La cuenta se verifica cambiando al ícono que pide la página. La base elige el ícono entre los iniciales (0 a 28, que se supone que todas las cuentas tienen) y **nunca el actual**: si no, alguien podría vincular la cuenta de otro sin tocarla. Riot tarda en mostrar el cambio: en la primera prueba, unos 5 minutos. Por eso se comprueba a los 6 minutos y se reintenta una vez un minuto después; vence a los 10. La base decide cuándo toca, así que dos pestañas no gastan el reintento, y guarda el fallo (`fallida_en`) para mostrarlo aunque se recargue la página.

La comprobación la dispara el navegador desde cualquier página del sitio; con todo cerrado, vence. No hay tarea en el servidor porque Riot no corre en Vercel sin clave de producción y entonces se usará RSO. Falla por una de dos vías: el servidor informa que el reintento no vinculó, o `pg_cron` cierra cada minuto las vencidas. Gastar el reintento todavía no es fallar: Riot aún no responde. Vincular con ícono exige la verificación comprobada y sin cerrar, para no vincular después de avisar que falló.

Entre una búsqueda y otra el perfil espera 30 segundos; protege la cuota de la clave de Riot. Se registra antes de llamar a Riot y vincular o desvincular no quita la espera. No es historial: vincular consume la verificación y anonimizar borra sus datos. El vínculo se audita aparte.

### D15. Los avisos los crea la base y no repiten datos
`notificaciones` guarda a quién, qué tipo y si se leyó. Se crean en la misma transacción que el hecho: con triggers donde varias funciones lo producen (invitación creada o resuelta, verificación fallida) y dentro de `vincular_cuenta_riot`, que es la única que vincula.

Una invitación solo se apunta; su equipo y su estado se leen de `invitaciones_equipos`. Responderla, cancelarla o disolver el equipo marca el aviso como leído. Los de Riot copian el Riot ID, porque la verificación se sobrescribe y la cuenta puede cambiar de dueño.

Cada quien ve solo las suyas, ni el admin ve las de otros, y las marca por función. No son historial: se borran a los 90 días y al anonimizar. Se actualizan al navegar y al volver a la pestaña; Realtime se puede sumar sin cambiar la tabla.

### D16. Un borrador, aunque esté cancelado, solo lo ve un admin
`publicado_en` distingue un borrador cancelado de un torneo publicado y cancelado: la RLS mira esa columna y no el estado. Publicar no tiene vuelta y nada se borra.

Mientras no haya pagos, `publicar_torneo` y `editar_torneo` rechazan un torneo publicado con cuota; el borrador sí la guarda. Con la inscripción ya cerrada se puede corregir lo demás, pero no mover el cierre al pasado.

`crear_torneo` y `editar_torneo` reciben `p_datos jsonb` con los nombres de las columnas y solo leen las editables: región, moneda, estado y autor no salen de ahí. Son 15 datos; como parámetros se repetirían en cuatro funciones y sus permisos.

### D17. Las reglas para inscribirse viven en una función
`privado.candidatos_inscripcion` devuelve el roster y lo que le impide a cada quien entrar. La usan la página, que lo muestra antes de confirmar, y `inscribir_equipo`, que exige 5 titulares sin problemas y guarda la foto. Un suplente que no cumple queda fuera sin bloquear al equipo.

Por ahora una inscripción solo está `confirmada` o `cancelada`; los pagos agregan los demás estados y `vence_en`. `rango_actualizado_en` se copia en la foto porque el rango puede ser viejo.

Un equipo o una cuenta de Riot están atados mientras su torneo esté `publicado` o `en_curso`: el equipo no se disuelve, la cuenta no se desvincula y el perfil no se anonimiza. Inscribir bloquea las cuentas del roster y desvincular escribe antes de revisar, así que una espera a la otra. Solo un admin libera a un jugador o cancela una inscripción, con motivo y auditado.

Los índices de D4 son la última defensa: con el torneo bloqueado, el error que se ve es el de la función.

### D18. Una scrim se acuerda entre capitanes y la cierra el reloj
Publica, acepta, responde y cancela solo el capitán, por función; un admin cancela con motivo auditado. `aceptar_scrim` es un solo UPDATE que exige `disponible`: si dos equipos llegan a la vez, el segundo espera la fila, ya no la encuentra disponible y recibe un error. Orden de bloqueo: **perfil propio → equipo → scrim**. Disolver un equipo cancela sus scrims pendientes antes de cerrar el roster.

Nadie marca una scrim como jugada: `pg_cron` cancela cada minuto las disponibles o tomadas que ya empezaron y pasa a `jugada` las confirmadas 3 horas después del inicio. Hasta entonces se puede cancelar una confirmada, por si el rival no llegó. Las 3 horas son un supuesto: una BO5 rara vez dura más.

Contacto [S27]: con la scrim confirmada, cada capitán ve el usuario de Discord del otro. No se guarda: `contacto_scrim` lo lee de `auth.identities` (lo pone Supabase al entrar con Discord) y solo responde a los dos capitanes. Quien entró con Google no tiene Discord y se muestra solo su nombre de usuario.

Los avisos los crea un trigger al cambiar el estado, porque cancelan tres caminos (capitán, disolver y la tarea). Van al capitán del otro equipo, nunca a quien canceló, y la tarea no avisa. Responder o cerrar una tomada marca como leído su aviso pendiente.

### D19. Las llaves se calculan en TypeScript y la base valida su forma
Una función pura de TypeScript por formato arma la etapa: partidos, rondas, a dónde pasan ganador y perdedor, y byes. Se prueba con Vitest caso por caso. `generar_etapa` (solo admin) la recibe como jsonb y, antes de guardar, valida que:
- cada participante de la etapa aparezca una sola vez en su primera ronda;
- cada lado de un partido lo alimente un solo partido, de una ronda anterior de la misma etapa;
- los byes vengan resueltos y el mejor de sea 1, 3 o 5.

Escribir en PL/pgSQL la doble eliminación o el emparejamiento suizo sería difícil de probar y de mantener; validar la forma es corto. La siembra sale del rango promedio de los titulares inscritos (`inscripciones_jugadores` ya guarda el rango) y, si empatan, del orden de inscripción [S34]. El admin la ve y la puede reordenar antes de generar.

### D20. Cada partido sabe a dónde pasan el ganador y el perdedor
`siguiente_ganador_id`/`lado_ganador` y `siguiente_perdedor_id`/`lado_perdedor` apuntan al partido y lado (`a` o `b`) que alimentan. Confirmar un resultado llena esos lados en la misma transacción; el partido que queda con sus dos lados pasa a `listo` y avisa a los capitanes. No hay tabla de rondas: la ronda es una columna.

Byes y vacíos los resuelve `resolver_vacios` en cadena, al generar y después de cada resultado: un partido al que ya no llegará nadie por un lado es `bye` si tiene un equipo, que pasa a su siguiente lado, y `vacio` si no tiene ninguno. En doble eliminación aparecen en perdedores y en el reinicio de la gran final, que queda `vacio` si gana el que viene de ganadores. Round robin y suizo no tienen enlaces; sus posiciones se calculan (D22). Orden de bloqueo: **perfil propio → torneo → partido → partidos siguientes, por id**.

### D21. Dos reportes iguales confirman; lo demás lo revisa un admin
Reporta el capitán actual de cada equipo del partido [S41], una vez: ganador, juegos, si fue por ausencia (W.O.) y, opcional, una captura en el bucket privado `capturas`. Si los dos reportes coinciden, se confirma en la misma transacción.

Plazos (decididos el 26 nov 2026), contados desde que el partido está listo o desde el inicio del torneo, lo que pase después:
- 15 minutos para empezar. Quien no se presenta pierde por ausencia; lo reporta el rival.
- 1 hora por partida del mejor de: una BO3 tiene hasta 3 horas.
- 10 minutos más para reportar.

El límite se calcula (`reportar_antes_de`) y no se guarda, para que los plazos vivan en una sola función. Si los reportes no coinciden, o vence el límite sin los dos, el partido pasa a `en_revision` y se avisa a los admins. Nada se confirma solo: un admin decide con motivo auditado. `pg_cron` revisa cada minuto los vencidos. Los reportes son historial: no se editan ni se borran.

Un admin puede corregir un partido confirmado, con motivo, solo si ninguno de los partidos que alimenta está confirmado [S42]. La corrección cambia los lados que ese partido llenó.

Avisos nuevos: `partido_listo` (a los dos capitanes, con el límite), `resultado_reportado` (al otro capitán, para que reporte), `partido_en_revision` (a los admins) y `partido_resuelto` (a los dos capitanes, cuando decide un admin).

### D22. Posiciones calculadas, lugares finales guardados
Las posiciones de round robin y suizo las calcula la vista `clasificaciones` (`security_invoker`), porque cambian con cada resultado. Es vista y no función porque son públicas y anónimo no ejecuta funciones; la misma vista la usan la página y `finalizar_torneo`. Cada victoria vale 1 punto. Desempates [S36]:
- Suizo: Buchholz (suma de puntos de los rivales), diferencia de juegos y enfrentamiento directo.
- Round robin: enfrentamiento directo y diferencia de juegos.

En suizo se juegan `ceil(log2(n))` rondas, para que solo uno pueda ganarlas todas. La primera enfrenta a la mitad de arriba con la de abajo; cada siguiente la genera un admin con `generar_ronda` cuando termina la anterior [S43]: el servidor empareja por la tabla y la base valida que nadie juegue dos veces, que no se repitan cruces y que nadie descanse dos veces. Con un número impar descansa el peor clasificado que no haya descansado, y el descanso cuenta como victoria sin rival.

En una etapa sin enlaces (round robin, suizo) las rondas se juegan una tras otra: al generar solo la ronda 1 queda lista, y confirmar el último partido de una ronda abre la siguiente.

En eliminación directa y doble, el campeón gana el último partido jugado y los demás quedan por su última derrota: perder más tarde en la llave (ganadores, perdedores, gran final y, dentro de cada una, la ronda) da mejor lugar, y empatan los que cayeron en la misma ronda.

Los lugares finales sí se guardan en `inscripciones.lugar` al finalizar, porque son historial y la base del premio. Un empate que decide un lugar premiado o un pase a la siguiente etapa lo rompe un admin con motivo auditado (`desempatar_etapa`, que llena `participantes_etapa.desempate`) [S37]; nunca el azar (pregunta 23 y reglas de Riot).

### D23. Un torneo avanza por etapas que abre y cierra un admin
`iniciar_torneo` exige el torneo `publicado`, la inscripción cerrada y el mínimo de equipos; lo pasa a `en_curso` y genera la primera etapa. Sin el mínimo no inicia, y cancelarlo sigue siendo decisión de un admin [S26].

| Formato del torneo | Etapas |
|---|---|
| Eliminación directa, doble, round robin, suizo | Una |
| Grupos | Round robin por grupos y, después, eliminación directa con los primeros de cada grupo. El tamaño de grupo y cuántos pasan los fija el admin al crear el torneo; el cruce es 1.º A contra 2.º B [S38] |
| Play-ins | Una ronda entre las semillas que no caben en la llave principal (la potencia de 2 que cabe en los inscritos; la mejor contra la peor) y, después, la llave con los ganadores y los que entraron directo, en orden de siembra. Los que pierden en play-ins quedan después de todos los de la llave. Si los inscritos ya son potencia de 2, no hacen falta [S38] |

Cerrar una etapa (`cerrar_etapa`, admin) exige todos sus partidos confirmados o `bye` y ningún empate en el corte, y guarda la siguiente solo con los clasificados (`guardar_etapa` recibe qué inscripciones esperar). En grupos, el número de grupos sale de los inscritos y del tamaño (`ceil(n / tamaño)`), se reparten en serpiente por semilla y el playoff se siembra con todos los 1.º y luego los 2.º, así que el 1.º A juega contra el 2.º B. Los que no pasan quedan después de los de la llave; los p-ésimos de cada grupo comparten lugar. `finalizar_torneo` (admin) cierra la última, guarda los lugares y pasa el torneo a `finalizado`. Desde ahí `tiene_inscripcion_activa` ya libera equipos y cuentas. El mejor de se fija por etapa, con uno propio para la final [S39]. No hay hora fija por partido: corre el plazo de D21 [S40].

## 3. Modelo conceptual

```mermaid
erDiagram
  perfiles ||--o{ roles_plataforma : recibe
  perfiles |o--o{ cuentas_riot : vincula
  rangos |o--o{ cuentas_riot : clasifica
  perfiles ||--o| verificaciones_riot : intenta
  perfiles ||--o{ jugadores_equipos : integra
  equipos ||--o{ jugadores_equipos : tiene
  equipos ||--o{ invitaciones_equipos : envia
  perfiles ||--o{ invitaciones_equipos : recibe
  perfiles ||--o{ notificaciones : recibe
  invitaciones_equipos ||--o| notificaciones : avisa

  rangos |o--o{ torneos : limita
  torneos ||--o{ premios_torneo : reparte
  torneos ||--o{ inscripciones : recibe
  equipos ||--o{ inscripciones : solicita
  inscripciones ||--o{ inscripciones_jugadores : incluye
  perfiles ||--o{ inscripciones_jugadores : participa
  cuentas_riot ||--o{ inscripciones_jugadores : identifica
  inscripciones ||--o{ pagos : genera
  pagos ||--o{ reembolsos : devuelve
  eventos_pasarela }o--o| pagos : actualiza
  premios_torneo ||--o{ pagos_premios : liquida
  inscripciones ||--o{ pagos_premios : gana

  scrims ||--o{ notificaciones : avisa

  torneos ||--o{ etapas : divide
  etapas ||--o{ participantes_etapa : siembra
  inscripciones ||--o{ participantes_etapa : compite
  etapas ||--o{ partidos : contiene
  participantes_etapa |o--o{ partidos : juega
  partidos |o--o{ partidos : alimenta
  partidos ||--o{ reportes_partido : recibe
  participantes_etapa ||--o{ reportes_partido : reporta
  partidos ||--o{ notificaciones : avisa
  equipos ||--o{ scrims : publica
  equipos |o--o{ scrims : acepta
  rangos |o--o{ scrims : limita
```

## 4. Diccionario de datos

Convenciones: `id` es `bigint identity` salvo que se indique. Todas llevan `creado_en timestamptz`; las editables, `actualizado_en`. `creado_por` → `perfiles`, obligatorio salvo donde se diga. Textos con CHECK de longitud. Estados y tipos como `text` con CHECK. Toda FK lleva índice y ninguna usa cascada. "?" = admite nulo.

### Fase 1

**perfiles** — `id uuid` PK → `auth.users`. Sin `creado_por`: el dueño es `id`.

| Columna | Tipo | Regla |
|---|---|---|
| nombre_usuario | text | Único sin distinguir mayúsculas |
| anonimizado_en | timestamptz? | [S11] |
| edad_minima_confirmada_en | timestamptz? | Cuándo confirmó tener 13 años o más y aceptó los términos; la hora la pone un trigger, no el cliente. Nula en perfiles anteriores a la regla (12 dic 2026). La política de alta la exigirá en el paso 2 (#120) |

**privado.roles_plataforma** — historial de permisos.

| Columna | Tipo | Regla |
|---|---|---|
| perfil_id | uuid | FK |
| rol | text | `admin`. Jugador es no tener fila |
| revocado_en | timestamptz? | Único `(perfil_id, rol)` sin revocar |
| revocado_por | uuid? | FK |

`creado_por` admite nulo solo para el primer admin, que se crea a mano por SQL.

**privado.auditoria** — correcciones de admin y cambios de estado. Solo se inserta (trigger). `actor_id`? (nulo = sistema), `accion`, `tabla`, `registro_id text`, `antes jsonb`?, `despues jsonb`?, `motivo` (obligatorio si actúa un admin).

**rangos** — catálogo ordenado, para comparar rangos con `<` y `>`.

| Columna | Tipo | Regla |
|---|---|---|
| id | smallint | PK; el orden. 31 filas, de Hierro IV a Challenger |
| liga, division | text, text? | Único; sin división desde Maestro |

**cuentas_riot** — vinculación y elegibilidad.

| Columna | Tipo | Regla |
|---|---|---|
| perfil_id | uuid? | FK. Nulo si se desvinculó; no se puede con inscripción activa |
| puuid | text | Único global. No público |
| nombre_juego, etiqueta | text | Riot ID; puede cambiar |
| region | text | CHECK: `LAN` |
| rango_id | smallint? | FK. Nulo = sin clasificar. SoloQ [S14] |
| rango_actualizado_en | timestamptz? | |
| verificada_en | timestamptz? | Obligatorio si hay perfil; nulo si se desvinculó |
| metodo_verificacion | text? | `icono`, `rso`; igual que `verificada_en` |

Una cuenta vinculada por perfil: único parcial `(perfil_id)` [S15]. Solo se guardan vínculos verificados: como `puuid` es único, uno sin verificar le bloquearía la cuenta a su dueño. Vincula el servidor (`service_role`), después de comprobar con Riot. Antes de guardar puuids reales hay que confirmar con Riot si cambian al pasar de clave personal a producción; si cambian, se recalculan desde el Riot ID.

**privado.verificaciones_riot** — último intento y verificación pendiente (D14). Sin `creado_por`: el dueño es `perfil_id`.

| Columna | Tipo | Regla |
|---|---|---|
| perfil_id | uuid | PK, FK |
| ultimo_intento_en | timestamptz | El siguiente, 30 segundos después. Sin `creado_en`: no aporta |
| puuid, nombre_juego, etiqueta, region | text? | Cuenta pedida. Igual que `cuentas_riot` |
| icono_id | smallint? | 0–28 |
| comprobaciones | smallint? | 0–2; con 2 ya falló |
| siguiente_en | timestamptz? | Cuándo toca comprobar |
| vence_en | timestamptz? | Todas las opcionales anteriores van juntas: llenas o nulas |
| fallida_en | timestamptz? | Solo con una cuenta pedida. Al llenarse crea el aviso |

**equipos**

| Columna | Tipo | Regla |
|---|---|---|
| nombre, slug | text | Únicos; el nombre sin distinguir mayúsculas, entre no disueltos |
| region | text | CHECK: `LAN` |
| logo_ruta | text? | Ruta en el bucket `logos`, no una URL. Opcional [S31] |
| disuelto_en | timestamptz? | No con inscripciones activas |

**jugadores_equipos** — roster, staff incluido (D3).

| Columna | Tipo | Regla |
|---|---|---|
| equipo_id, perfil_id | bigint, uuid | FK. Único `(equipo_id, perfil_id)` abierto |
| tipo | text | `titular`, `suplente`, `staff` |
| rol_juego | text? | `top`, `jungla`, `mid`, `adc`, `support`, `coach`, `fill`. Obligatorio en titular y suplente |
| es_capitan | boolean | Único `(equipo_id)` abierto con capitán |
| salida_en | timestamptz? | No anterior a `creado_en` |
| salida_por | uuid? | FK. Quién cerró la fila; junto con `salida_en` |

Hasta 5 titulares y 5 suplentes: función que bloquea el equipo. El índice único garantiza *como máximo* un capitán; que siempre haya uno lo garantizan las funciones (el capitán transfiere antes de salir).

**invitaciones_equipos** — nadie entra a un equipo sin aceptar [S16].

| Columna | Tipo | Regla |
|---|---|---|
| equipo_id, perfil_id | bigint, uuid | FK. Único `(equipo_id, perfil_id)` pendiente |
| tipo, rol_juego | text, text? | Igual que el roster |
| estado | text | `pendiente`, `aceptada`, `rechazada`, `cancelada` |
| respondida_en | timestamptz? | Nulo solo si está pendiente |

**notificaciones** — avisos dentro de la plataforma (D15). Sin `creado_por`: las crea la base.

| Columna | Tipo | Regla |
|---|---|---|
| perfil_id | uuid | FK. Quién la recibe |
| tipo | text | `riot_vinculada`, `riot_fallida`, `invitacion_equipo`, `inscripcion_torneo` |
| invitacion_id | bigint? | FK, única. Solo en `invitacion_equipo` |
| riot_id | text? | `Nombre#LAN`. Solo en los de Riot |
| inscripcion_jugador_id | bigint? | FK, única. Solo en `inscripcion_torneo`; el capitán que inscribe no recibe aviso |
| leida_en | timestamptz? | No cambia al marcarla otra vez |

### Fase 2

**torneos**

| Columna | Tipo | Regla |
|---|---|---|
| nombre, slug | text | Nombre de 3 a 80, se puede repetir; slug único y fijo |
| descripcion | text? | Hasta 5000 |
| formato | text | `eliminacion_directa`, `doble_eliminacion`, `suizo`, `round_robin`, `grupos`, `play_ins` |
| region | text | CHECK: `LAN` |
| rango_min_id, rango_max_id | smallint? | FK; mínimo ≤ máximo. Categoría de elo: [S17] |
| tipo_horario | text | `fijo`, `flexible` [S18] |
| inscripcion_abre_en, inscripcion_cierra_en, inicio_en | timestamptz | abre < cierra ≤ inicio |
| cupo_equipos | integer | ≥ mínimo |
| minimo_equipos | integer | 4 ≤ mínimo ≤ cupo, siempre obligatorio: Riot pide 20 participantes [S32] |
| cuota_centavos | bigint | ≥ 0; 0 = gratis [S8] |
| moneda | text | CHECK: `USD` |
| tipo_bolsa | text | `fija`, `variable` |
| bolsa_fija_centavos | bigint? | Solo con fija; ≥ 70 % de cuota × cupo, por Riot |
| bolsa_variable_pb | integer? | Solo con variable; 7000–10000, por Riot [S4]. Exige cuota > 0 |
| equipos_por_grupo, clasifican_por_grupo | smallint? | Obligatorios solo con formato `grupos` (decidido 26 nov 2026): 3 ≤ equipos ≤ 16; 1 ≤ clasifican < equipos. El número de grupos sale de los inscritos al iniciar |
| estado | text | Ver transiciones |
| publicado_en | timestamptz? | Nulo en borrador; obligatorio desde que se publica (D16) |

Desde la primera inscripción no cambian cuota, moneda, bolsa, premios, formato, grupos ni rangos, y el cupo no baja de los lugares ocupados [S19].

**premios_torneo** — `torneo_id`, `lugar` (≥ 1, único por torneo), `porcentaje_pb` (1–10000). Al publicar deben sumar 10000.

**inscripciones** — sin `creado_por`: es `capitan_id`. Las filas con pago llegan con los pagos (D17).

| Columna | Tipo | Regla |
|---|---|---|
| torneo_id, equipo_id | bigint | FK. Único `(torneo_id, equipo_id)` pendiente o confirmada; único `(id, torneo_id)` para la FK compuesta |
| capitan_id | uuid | FK. Capitán al inscribirse; paga y cobra [S20] |
| estado | text | `confirmada`, `cancelada`. Con pago: `pendiente_pago`, `expirada` |
| vence_en | timestamptz? | Con pago: obligatorio si está pendiente [S6] |
| cancelada_en | timestamptz? | Coherente con el estado |
| confirmada_en | timestamptz? | Con pago; sin él es `creado_en` |

**inscripciones_jugadores** — foto del roster (D2, D4). Sin `creado_por`: lo tiene la inscripción.

| Columna | Tipo | Regla |
|---|---|---|
| inscripcion_id, torneo_id | bigint | FK compuesta a `inscripciones` |
| jugador_id | uuid | FK a `perfiles` |
| cuenta_riot_id | bigint | FK |
| rango_id, rango_actualizado_en | smallint?, timestamptz? | FK. Rango al inscribirse y su fecha: prueba de elegibilidad |
| tipo, rol_juego | text | `titular`, `suplente`; el staff no entra [S21]. Rol obligatorio |
| retirado_en | timestamptz? | Se llena al expirar, cancelar o si un admin cambia el roster [S9][S10] |

Mínimo 5 titulares con cuenta de Riot verificada y rango permitido [S22]. Sin clasificar solo entra si el torneo no limita rango.

**pagos**

| Columna | Tipo | Regla |
|---|---|---|
| inscripcion_id | bigint | FK. Único parcial: un pago `creado` |
| pagador_id | uuid | FK |
| pasarela | text | CHECK: `stripe` (decidido 26 nov 2026) |
| pasarela_pago_id | text? | Único `(pasarela, pasarela_pago_id)` |
| cuota_centavos | bigint | > 0 |
| comision_centavos | bigint | ≥ 0 |
| total_centavos | bigint | Columna generada: cuota + comisión |
| moneda | text | CHECK: `USD` |
| estado | text | `creado`, `confirmado`, `fallido`, `expirado` |
| confirmado_en | timestamptz? | Solo si está confirmado |

Montos, pagador e inscripción no se modifican (trigger). Un torneo gratis no genera pago.

**privado.eventos_pasarela** — `pasarela`, `evento_id` (únicos juntos), `tipo`, `pago_id`?, `datos jsonb`, `procesado_en`?, `error`?. Sin `creado_por`: lo escribe el servidor.

**reembolsos**

| Columna | Tipo | Regla |
|---|---|---|
| pago_id | bigint | FK |
| monto_centavos | bigint | > 0 |
| motivo | text | `torneo_cancelado`, `sin_cupo`, `jugador_ocupado`, `pago_duplicado`, `correccion_admin` |
| estado | text | `pendiente`, `enviado`, `confirmado`, `fallido` |
| clave_idempotencia | text | Único |
| pasarela_reembolso_id | text? | |
| creado_por | uuid? | Nulo = sistema; obligatorio en `correccion_admin` |

**pagos_premios** — pago manual al capitán.

| Columna | Tipo | Regla |
|---|---|---|
| torneo_id | bigint | Para las FK compuestas: premio e inscripción del mismo torneo |
| premio_torneo_id, inscripcion_id | bigint | FK; del mismo torneo. Único por premio entre no anulados [S23] |
| beneficiario_id | uuid | FK. Capitán de la inscripción [S20] |
| monto_centavos, moneda | bigint, text | Fijados al finalizar (D9) |
| estado | text | `pendiente`, `pagado`, `verificado`, `anulado` |
| comprobante_ruta | text? | Bucket privado; obligatorio desde `pagado` |
| pagado_en, pagado_por | timestamptz?, uuid? | Desde `pagado` |
| verificado_en, verificado_por | timestamptz?, uuid? | FK. Quién verifica: un admin [S24] |
| anulado_en | timestamptz? | Solo en `anulado` |

Se crean al finalizar el torneo (`crear_premios`), uno por lugar con premio y monto mayor que cero; un empate en un lugar con premio no deja finalizar. Marcar pagado exige el comprobante, ya subido a `comprobantes/<pago>/`, y avisa al capitán (`premio_pagado`). Verificar y anular son de admin y quedan auditados; un premio verificado no se anula.

### Fase 3

**scrims**

| Columna | Tipo | Regla |
|---|---|---|
| equipo_anfitrion_id | bigint | FK |
| equipo_rival_id | bigint? | FK; distinto del anfitrión. Nulo si está disponible, obligatorio si está tomada, confirmada o jugada; al cancelarse conserva el que tenía |
| inicio_en | timestamptz | Futuro al publicar (función) |
| formato | text | `BO1`, `BO3`, `BO5` |
| servidor | text | CHECK: `LAN` |
| rango_min_id, rango_max_id | smallint? | FK; mínimo ≤ máximo. Solo informativo [S25] |
| estado | text | Ver transiciones |
| cancelada_en | timestamptz? | Obligatoria si y solo si está cancelada |
| cancelada_por | uuid? | FK. Nulo si la canceló la tarea |

`notificaciones` suma `scrim_id` (FK) y los tipos `scrim_tomada`, `scrim_confirmada`, `scrim_rechazada` y `scrim_cancelada` (D18).

### Fase 4

`torneo_id` se repite en las tres primeras tablas para que las FK compuestas impidan mezclar torneos, como en D4.

**etapas**

| Columna | Tipo | Regla |
|---|---|---|
| torneo_id | bigint | FK. Único `(id, torneo_id)` para las FK compuestas |
| numero | smallint | ≥ 1; único por torneo |
| tipo | text | `eliminacion_directa`, `doble_eliminacion`, `round_robin`, `suizo` |
| grupos, clasifican | smallint? | Solo round robin: grupos ≥ 1; cuántos pasan por grupo, si hay otra etapa. Con formato `grupos` se copian del torneo al iniciar |
| rondas | smallint? | Solo suizo; ≥ 1 |
| mejor_de, mejor_de_final | smallint | 1, 3 o 5 [S39] |
| gran_final_reinicio | boolean | Solo doble: si gana el de perdedores, se juega otra [S38] |
| estado | text | `pendiente`, `en_curso`, `finalizada` |

**participantes_etapa** — la siembra. Sin `creado_por`: lo tiene la etapa.

| Columna | Tipo | Regla |
|---|---|---|
| etapa_id, torneo_id | bigint | FK compuesta a `etapas`. Único `(id, etapa_id)` para `partidos` |
| inscripcion_id | bigint | FK compuesta `(inscripcion_id, torneo_id)` a `inscripciones`; única por etapa |
| semilla | smallint | ≥ 1; única por etapa [S34] |
| grupo | smallint? | Solo round robin por grupos |
| desempate | smallint? | ≥ 1. Orden que fija un admin entre empatados (D22) |

**partidos**

| Columna | Tipo | Regla |
|---|---|---|
| etapa_id, torneo_id | bigint | FK compuesta a `etapas` |
| llave | text | `principal`; en doble también `perdedores` y `gran_final` |
| grupo | smallint? | Solo round robin por grupos |
| ronda, posicion | smallint | ≥ 1. Único `(etapa_id, llave, coalesce(grupo, 0), ronda, posicion)` |
| mejor_de | smallint | 1, 3 o 5 |
| participante_a_id, participante_b_id | bigint? | FK compuesta con `etapa_id` a `participantes_etapa`; distintos. Nulos hasta que lleguen |
| siguiente_ganador_id, lado_ganador | bigint?, text? | FK a `partidos`; lado `a` o `b`; los dos o ninguno |
| siguiente_perdedor_id, lado_perdedor | bigint?, text? | Igual; solo en doble |
| estado | text | Ver transiciones |
| listo_en | timestamptz? | Cuándo tuvo sus dos lados; de aquí parte el plazo (D21) |
| motivo_revision | text? | `reportes_distintos`, `sin_reporte`, `sin_checkin` (nadie hizo check-in) o `checkin_sin_hora` (sin hora programada y un solo check-in: no hay W.O. automático); solo en `en_revision` |
| ganador_id | bigint? | Uno de los dos participantes. Obligatorio en `confirmado` y `bye` |
| juegos_a, juegos_b | smallint? | El ganador llega a la mayoría del mejor de; sin juegos si fue por ausencia |
| por_ausencia | boolean | W.O. |
| confirmado_en | timestamptz? | Obligatorio en `confirmado` |
| confirmado_por | uuid? | FK. Nulo si lo confirmaron los dos reportes; el admin si decidió él |

Que cada lado lo alimente un solo partido cruza dos pares de columnas, así que lo valida `generar_etapa` (D19).

**reportes_partido** — historial: sin UPDATE ni DELETE.

| Columna | Tipo | Regla |
|---|---|---|
| partido_id | bigint | FK |
| participante_id | bigint | Lado que reporta; único `(partido_id, participante_id)` |
| reportado_por | uuid | FK. Capitán actual del equipo [S41] |
| ganador_id | bigint | Uno de los dos participantes |
| juegos_a, juegos_b, por_ausencia | | Mismas reglas que en `partidos` |
| captura_ruta | text? | Bucket privado `capturas`, carpeta del partido |

**inscripciones** suma `lugar smallint?` (≥ 1), que se llena al finalizar (D22). **notificaciones** suma `partido_id` y los tipos `partido_listo`, `resultado_reportado`, `partido_en_revision` y `partido_resuelto`.

## 5. Estados

| Entidad | Transiciones válidas |
|---|---|
| Torneo | borrador → publicado → en_curso → finalizado; borrador, publicado o en_curso → cancelado |
| Inscripción | pendiente_pago → confirmada, expirada o cancelada; expirada → confirmada (pago tardío con lugar); confirmada → cancelada (torneo cancelado o admin) |
| Pago | creado → confirmado, fallido o expirado; fallido o expirado → confirmado (la pasarela puede avisar tarde) |
| Reembolso | pendiente → enviado → confirmado o fallido; fallido → enviado |
| Premio | pendiente → pagado → verificado; pendiente o pagado → anulado (admin, auditado) |
| Etapa | pendiente → en_curso → finalizada |
| Partido | pendiente → listo → confirmado (dos reportes iguales); listo → en_revision (reportes distintos o plazo vencido) → confirmado (admin); pendiente → bye (un solo equipo y nadie más por llegar) o vacio (ningún equipo por llegar: perdedores sin rivales o reinicio que no hace falta); confirmado → confirmado (corrección de admin, auditada, si nada de lo que alimenta está confirmado) |
| Scrim | disponible → tomada → confirmada → jugada (la tarea, 3 h después del inicio); tomada → disponible (el anfitrión rechaza); disponible, tomada o confirmada → cancelada (un capitán, un admin, disolver el equipo o, si no se confirmó a tiempo, la tarea) |

- "Inscripciones abiertas" no se guarda: es `publicado` y fecha dentro del rango.
- Un torneo pasa a `en_curso` con `iniciar_torneo` y a `finalizado` con `finalizar_torneo` (D23).
- Un torneo con mínimo no pasa a `en_curso` si no lo alcanza. Cancelarlo lo confirma un admin [S26].
- Pago tardío: se confirma si el torneo sigue `publicado`, hay lugar, el equipo no tiene otra inscripción activa y sus jugadores siguen libres. Si no, reembolso completo [S6].

## 6. Permisos

| Tabla | Anónimo | Usuario | Capitán | Admin |
|---|---|---|---|---|
| perfiles | Lee | + edita su `nombre_usuario` | | |
| rangos | Lee | Lee | | |
| cuentas_riot | Lee Riot ID y rango | Igual; desvincula por función. Vincula el servidor | | |
| equipos, jugadores_equipos | Lee | + crea equipo por función | Gestiona el suyo por función | Quita logos (auditado) |
| invitaciones_equipos | — | Las suyas | Las de su equipo | Lee todo |
| notificaciones | — | Las suyas; las marca por función | Igual | Igual |
| torneos, premios_torneo | Lee publicados, aunque se cancelen | Igual | | Lee todo; crea, edita, publica y cancela por función |
| inscripciones, inscripciones_jugadores | Lee confirmadas | + las que lo incluyen | + las de su equipo; inscribe por función | Todo, por función |
| pagos, reembolsos | — | Los que él pagó | Igual: por pagador, no por equipo | Lee todo; corrige por función |
| pagos_premios | — | Los que él cobra | | Todo, por función |
| scrims | Lee disponibles | Igual | + los de su equipo; publica, acepta, responde y cancela por función; ve el Discord del otro capitán si está confirmada | Lee todo, cancela con motivo (auditado) |
| etapas, participantes_etapa, partidos | Lee si el torneo es visible | Igual | Igual | Genera, cierra, resuelve y corrige por función, auditado |
| reportes_partido | — | — | Los de partidos de su equipo; reporta por función | Lee todo |
| Todo `privado` | — | — | — | Solo por función |

- `public.es_admin()` solo sirve a la app para decidir qué mostrar.
- `privado.es_admin()` y `privado.equipos_que_capitaneo()`, sin parámetros y sobre `auth.uid()`. La segunda devuelve los ids de una vez; evita la recursión de RLS en `jugadores_equipos` y evaluar una función por fila.
- `puuid` queda fuera mediante GRANT por columna, así que la app no puede pedir `select *` en `cuentas_riot`.
- Las funciones del webhook, de reembolsos y de verificación de Riot solo las ejecuta `service_role`.
- Bucket `logos`: lectura pública; sube y reemplaza el capitán, solo en la carpeta de su equipo; un admin puede quitarlo [S31]. Solo PNG, JPEG o WebP de hasta 1 MB; SVG no, porque puede llevar código. Cada subida usa un nombre nuevo, para no mostrar el anterior desde caché. `logo_ruta` la cambia una función que valida que la ruta sea de ese equipo.
- Bucket privado `comprobantes`: sube el admin; lee el admin y el beneficiario.
- Bucket privado `capturas`: sube el capitán, solo en la carpeta de un partido de su equipo que espera reporte; leen los capitanes del partido y el admin. Solo PNG, JPEG o WebP de hasta 2 MB.

## 7. Índices por pantalla

Además de los de FK y los únicos:

| Pantalla | Índice |
|---|---|
| Lista de torneos | `torneos (estado, inicio_en)` |
| Scrims disponibles | `scrims (servidor, inicio_en)` parcial sobre `disponible` |
| Tarea que cierra scrims | `scrims (inicio_en)` parcial sobre `disponible`, `tomada` y `confirmada` |
| Equipos de un torneo | `inscripciones (torneo_id, estado)` |
| Mis equipos | `jugadores_equipos (perfil_id)`, el de la FK |
| Notificaciones | `notificaciones (perfil_id, id desc)` |
| Contador de la campana | `notificaciones (perfil_id)` parcial sobre `leida_en` nulo |
| Llave de una etapa | El único de `partidos (etapa_id, llave, grupo, ronda, posicion)` |
| Mis partidos | `participantes_etapa (inscripcion_id)`, el de la FK |
| Partidos por revisar y plazos por vencer (admin y tarea) | `partidos (estado, listo_en)` parcial sobre `listo` y `en_revision` |
| Webhooks y reembolsos por procesar | Parciales sobre `procesado_en` nulo y `pendiente` |

Los demás filtros esperan a tener datos y medirlos.

## 8. Trazabilidad

| Requisito | Dónde se cumple |
|---|---|
| El capitán paga | `inscripciones.capitan_id`, `pagos.pagador_id`, `inscribir_equipo` |
| Cuota por torneo; comisión a cargo del equipo | `torneos.cuota_centavos`; `pagos` separa cuota, comisión y total |
| Inscrito solo si paga | Estado `confirmada`: lo pone el webhook o el torneo gratis [S8] |
| Sin bajas ni reembolso por baja | No hay función ni motivo de baja voluntaria |
| Bolsa fija o variable | CHECK en `torneos` |
| Mínimo de equipos o se cancela | `minimo_equipos` y la transición a `en_curso` |
| 1.º se lleva todo, configurable | `premios_torneo` |
| Premio manual con comprobante | `pagos_premios` y bucket privado |
| Solo admins crean torneos | Sin GRANT de escritura; la función exige `es_admin()` |
| Varios equipos, uno por torneo | Índices de D4 |
| Sin edad mínima | No se guarda la edad; pendiente [S2] |
| Logo de equipo | `equipos.logo_ruta` y bucket `logos` |
| LAN y USD | CHECK de región y moneda |
| Riot vinculado, no es login | `cuentas_riot`, separada de `auth` |
| Verificación con ícono | `privado.verificaciones_riot`, `iniciar_verificacion_riot`, `vincular_cuenta_riot` (D14) |
| Avisos dentro de la plataforma | `notificaciones`, sus triggers e `inscribir_equipo` (D15) |
| Resultado reportado por ambos capitanes; un admin resuelve, con captura | `reportes_partido`, estado `en_revision`, bucket `capturas` (D21) |
| Formatos del torneo | `etapas` y `partidos` (D19, D20, D23) |
| Scrims entre equipos | `scrims`, sus funciones, el trigger de avisos y la tarea `cerrar_scrims` (D18) |

## 9. Reglas del servidor

- Validar entrada, sesión y permisos en cada acción aunque la base también lo haga.
- Calcular la comisión según la pasarela, nunca con montos enviados por el navegador.
- Verificar la firma del webhook con el cuerpo sin modificar.
- Llamar a la pasarela y a Riot fuera de transacciones.
- Alinear la vigencia del cobro con `vence_en`. Si la pasarela exige más tiempo del apartado, hay que cancelar el cobro al vencer.

## 10. Plan tras la aprobación

1. Una migración por fase, con RLS, GRANT y funciones incluidos. Primero la 1.
2. Pruebas pgTAP por rol: las del skill, más pago duplicado, pago tardío, monto distinto, logo en la carpeta de otro equipo, dos scrims aceptados a la vez y perfil sin privilegios sobre `privado`.
3. Reinicio, pruebas y advisors en Supabase local; tipos generados.
4. Remoto: solo con confirmación explícita.
