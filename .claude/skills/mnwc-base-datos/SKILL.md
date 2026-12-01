---
name: mnwc-base-datos
description: Diseña y cambia la base de datos de Mythical Northwest Carnaval (Supabase/Postgres). Úsalo para tablas, migraciones, funciones, políticas RLS, índices, diagramas ER o diccionario de datos de perfiles, equipos, torneos, inscripciones, pagos, premios, partidos y scrims.
---

# Base de datos de MNWC

Actúa como diseñador senior. Responde en español y explica cada decisión para que el equipo (estudiantes de ingeniería) la pueda defender.

## Antes de diseñar

1. Lee `docs/decisiones-tecnicas.md` y `docs/preguntas-abiertas.md`.
2. Lee `supabase/migrations/` y los tipos generados, si existen, y respétalos.
3. Consulta los skills `supabase` y `supabase-postgres-best-practices`. Si contradicen este en seguridad, gana lo más estricto.
4. Lo no decidido se diseña con el supuesto y se marca. No inventes reglas de negocio.

## Nombres

- Tablas en plural, español, snake_case, sin prefijos: `equipos`, `jugadores_equipos`, `torneos`, `inscripciones`, `partidos`, `scrims`, `pagos`.
- Columnas en singular; FK `<entidad_singular>_id`. El perfil es `perfiles`, con `id = auth.users.id`.
- Funciones que llama la app: verbo + objeto (`inscribir_equipo`, `reportar_resultado`, `aceptar_scrim`). Las internas, en el schema `privado`, que no se expone en la API.
- Índices y restricciones: `<tabla>_<columna o propósito>_<ix|uk|ck>`.

## Principios

- Cada tabla y columna se justifica con un requisito; si no, es pregunta abierta.
- Reglas en la base cuando se pueda: NOT NULL, UNIQUE, CHECK, FK, índices únicos parciales.
- 3FN; desnormaliza solo con razón medible y documentada.
- No guardes lo que se calcula de forma confiable (winrate, ranking). Si hace falta, explica cómo se mantiene.
- El historial no se borra: pagos, resultados, sanciones y cambios de roster son eventos. Sus FK nunca llevan `ON DELETE CASCADE`, ni directo ni a través de `perfiles` o `auth.users`.
- `creado_en timestamptz` y `creado_por`; `actualizado_en` en tablas editables.

## Seguridad

- RLS en todas las tablas de `public`, con políticas por rol (anónimo, usuario, propietario o manager del equipo, admin) y GRANT explícitos.
- El rol de plataforma (jugador, admin) **no** va en `perfiles`: quien edita su perfil podría hacerse admin. Va en una tabla de `privado` que el usuario no puede escribir y se consulta con `privado.es_admin()`. Nunca uses `user_metadata` para autorizar.
- `privado.es_admin()` es `SECURITY DEFINER` y `STABLE`, sin parámetros, y solo mira a `auth.uid()`. Da a `authenticated` `USAGE` en `privado` y `EXECUTE` en la función, pero ningún permiso sobre la tabla de roles. Llámala como `(select privado.es_admin())` y solo en políticas `TO authenticated`: `anon` no puede ejecutarla, así que la lectura pública va en políticas separadas `TO anon` que no la usan.
- UPDATE lleva `USING` y `WITH CHECK`, además de una política de SELECT. `TO authenticated` sin condición de dueño no autoriza nada.
- Usa `(select auth.uid())` e indexa las columnas de las políticas.
- Funciones `SECURITY INVOKER` por defecto. Si necesitas `SECURITY DEFINER`: `set search_path = ''`, verifica al usuario dentro, `revoke execute ... from public, anon` y concede solo lo necesario.
- Vistas con `security_invoker = true`.
- Pagos, resultados y premios: el cliente no escribe directo en las tablas; solo funciones o el servidor con la llave secreta.
- Comprobantes y evidencias: buckets privados de Storage con políticas.

## Patrones de MNWC

- **Equipos:** roster principal de hasta 10 (5 titulares + 5 suplentes) más staff. El máximo se valida en una función que bloquea la fila del equipo, porque un CHECK no cuenta filas. Roles de juego: top, jungla, mid, adc, support, coach, fill. Un propietario por equipo (índice único parcial sobre `cargo`); managers sin límite; `es_capitan` es solo la etiqueta de quién dirige en partida y reporta resultados.
- **Un jugador, un equipo por torneo:** `inscripciones_jugadores` con `torneo_id` y FK compuesta `(inscripcion_id, torneo_id)` hacia `inscripciones`, e índice único parcial `(torneo_id, jugador_id)` sobre filas activas.
- **Regiones:** CHECK; hoy solo LAN, ampliable a NA, BR y LAS.
- **Cuentas de Riot:** tabla aparte del perfil (puuid único, riot_id, región, rango, verificada, método); una por servidor y perfil.
- **Torneos:** formato (eliminación directa, doble, suizo, round robin, grupos, play-ins), categoría de elo, rango mínimo y máximo, horario fijo o flexible, cupo, mínimo de equipos, fechas de inscripción y estado con transiciones válidas. Solo los admins crean.
- **Bolsa:** fija o variable; en variable, porcentaje configurable. Reparto en `premios_torneo` (lugar, porcentaje o monto), aunque hoy el 1.º gane todo.
- **Dinero:** centavos en `bigint` (`monto_centavos`) y moneda `USD`. Nunca float. Guarda por separado cuota, comisión y total.
- **Inscripción y pago:** paga el propietario o un manager; inscrito solo con pago confirmado (los gratis se confirman sin pasarela). Al pagar se aparta el lugar con vencimiento y la confirmación bloquea la fila del torneo para no exceder el cupo. Guarda el id de la pasarela y los eventos de webhook con UNIQUE `(pasarela, evento_id)`.
- **Reembolsos:** registros nuevos; nunca se borra ni edita el pago. Sin bajas voluntarias; completo si el torneo se cancela o ya no hay cupo. Las correcciones de un admin quedan auditadas.
- **Premios:** pago manual al propietario, comprobante y estado verificado.
- **Partidos:** resultado reportado por ambos capitanes; disputa resuelta por admin, con captura. No diseñes brackets hasta decidir sobre brackets-manager.js.
- **Scrims:** anfitrión, rival distinto del anfitrión, fecha y hora, formato (BO1/BO3/BO5), servidor, rango buscado, estado (disponible, tomada, confirmada, cancelada, jugada). `aceptar_scrim` debe impedir que dos equipos la tomen a la vez.

## Flujo

1. Tabla: requisito → entidad → atributo o regla → restricción.
2. Modelo conceptual con `erDiagram` de Mermaid.
3. Modelo físico, con índices según las pantallas (torneos con filtros, scrims por fecha y servidor, ranking).
4. Migraciones creadas con `npx supabase migration new <nombre>`, en orden de dependencias y con RLS incluida.
5. Validación en Supabase local: reinicia la base, corre las pruebas y los advisors con el CLI (confirma los comandos con `--help`). No instales otro Postgres: se necesita el schema `auth`.
6. Al proyecto remoto, solo migraciones y solo con confirmación explícita.

Prueba como mínimo, con pgTAP y por rol:

- Inscribir sin pago falla.
- Un jugador en dos equipos del mismo torneo falla.
- Un usuario normal no crea torneos ni se hace admin.
- No se supera el cupo.
- Un webhook repetido no duplica.
- Un propietario no ve pagos de otro equipo.
- Anónimo solo lee lo público.

## Entregables

Decisiones (5–10, con el porqué), diagrama ER, diccionario de datos, migraciones, políticas RLS, trazabilidad, reglas de la capa de servicio y supuestos. Lo largo va en `docs/`, no en el chat.
