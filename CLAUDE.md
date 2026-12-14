# Mythical Northwest Carnaval (MNWC)

Plataforma web de torneos y scrims de esports. Next.js + TypeScript + Supabase.

- Carlos es el dueño: decide las reglas del negocio, pero casi no programa; le pide a Claude lo que quiere. Juamp es el líder técnico y revisa sus PRs.
- Con Carlos, explica sin jerga y pregúntale por el negocio, no por la implementación. Lo que toque seguridad, datos de menores, permisos o base de datos, señálalo en el PR para que Juamp lo revise.
- Negocio: lee `docs/decisiones-tecnicas.md` y `docs/preguntas-abiertas.md` antes de una funcionalidad. Si algo no está decidido, usa el supuesto y dilo.
- Base de datos: usa el skill `mnwc-base-datos` para cualquier tabla, migración, función o política RLS.

## Idioma

- Respuestas, textos de la interfaz, tablas y columnas: español.
- Código y nombres de archivos: inglés. Excepción: las carpetas de rutas que ve el usuario van en español (`/perfil`), porque son la URL.
- Commits: Conventional Commits en español, con título y descripción, sin atribución a Claude.

## Versiones

- No confíes en la memoria: revisa `package.json`. La regla de leer la documentación de Next instalada vive en `AGENTS.md` (la escribe `next dev`).
- Next 16 con `cacheComponents: true` y `proxy.ts` (no `middleware.ts`).
- Tailwind 3 con `tailwind.config.ts`; no uses la configuración por CSS de v4.
- `next` y `eslint-config-next` van fijos en la misma versión; súbelos juntos.

## Arquitectura

- App Router con Server Components por defecto; `"use client"` solo si hay interactividad.
- Clientes de Supabase: `lib/supabase/server.ts` y `lib/supabase/client.ts`, creados en cada uso, nunca globales. `lib/supabase/admin.ts` usa la llave secreta: solo para funciones de `service_role` y después de verificar la sesión.
- Mutaciones con Server Actions o Route Handlers. Cada una verifica sesión y permisos y valida la entrada en el servidor con Zod.
- La llave secreta de Supabase solo en el servidor; nunca con `NEXT_PUBLIC_`.
- Tipos de la base generados con `npx supabase gen types`, nunca a mano.
- Pagos: el webhook verifica la firma y es idempotente. El redirect del navegador nunca confirma un pago. Los reembolsos y correcciones de un admin van por funciones auditadas.
- `lib/supabase/proxy.ts` manda a login toda ruta que no esté en `lib/auth/public-paths.ts`. Al crear páginas públicas o webhooks, agrégalos ahí con su prueba.

## UI

- Componentes pequeños en `components/`; primitivas en `components/ui/`.
- Accesibilidad: etiquetas en formularios, contraste, teclado.
- Páginas públicas renderizadas en servidor, con metadata.
- Identidad visual propia; no copies la de otras plataformas.

## Forma de trabajar

- Pendientes, errores y decisiones viven en issues de GitHub (`gh issue list`). El PR que resuelve uno lleva `Closes #N`; lo que encuentres y no arregles va a un issue nuevo, no a un documento.
- Antes de programar una funcionalidad, resume en 3–5 líneas rutas, tablas y componentes.
- Cambios pequeños. Corre `npm run lint`, `npm test` y `npm run build`; revisa en local los cambios de UI. Si cambias un flujo, corre `npm run test:e2e` y ajusta `e2e/`; no repitas a mano en el navegador lo que ya cubren.
- Corrige la causa, no el síntoma; primero reprodúcelo.
- En lógica de negocio, escribe antes la prueba y comprueba que falla por la razón esperada.
- Prueba comportamiento, no implementación. Si pasaría con la función vacía, no sirve.
- Valida los datos al entrar; la lógica de negocio va en funciones puras.
- Simplifica antes de agregar; una decisión vive en un solo lugar.
- Supabase local para desarrollar: `npm run dev:all` abre Docker, enciende Supabase, aplica las migraciones pendientes y corre `next dev`. Nunca cambies el esquema del proyecto remoto sin confirmación. El merge a `main` cuenta como confirmación: el CI aplica las migraciones (trabajo `migraciones`), así que no deben romper el código ya publicado.
- Sesiones en paralelo: cada una con `claude -w <nombre>`, en su worktree y su rama, sobre issues que no toquen los mismos archivos. En un worktree:
  - Corre primero `npm ci`: `.env.local` se copia solo (`.worktreeinclude`), pero `node_modules` no, y Turbopack no acepta un enlace a otra carpeta.
  - Supabase local es uno para todos: en un worktree no apliques migraciones ni corras pgTAP o e2e; eso se hace solo en la carpeta principal, una sesión a la vez. Si el issue necesita la base, dilo y detente.
  - Para ver la página usa otro puerto: `npm run dev -- -p 3001`.
- Subagentes: delega solo lo que trae mucha salida o lectura. `verificador` corre lint, pruebas, build y CI; `explorador` busca en muchos archivos o lee documentación larga. No uses `general-purpose`.
  - Si lo resuelves con una o dos herramientas, hazlo tú: un subagente arranca en frío.
  - Junta en una sola llamada todo lo que haya que verificar o buscar.
  - En el prompt da rutas y comandos exactos.
  - Confía en su reporte: no repitas sus comandos ni releas lo que ya resumió. Revisa los cambios con `git diff`.
  - Base de datos, permisos, pagos, pruebas de seguridad y decisiones no se delegan.
- Repo público para tener minutos de GitHub Actions, con licencia de todos los derechos reservados (`LICENSE`). Nunca subas llaves ni datos reales. Los PRs de forks corren el CI solo con aprobación.
- CI: en los servidores de GitHub. El runner propio (laptop de Juamp, `laptop-jdk2`, etiquetas `mnwc` y `mnwc-ligero`) se activa con la variable del repo `RUNNER_LABEL=mnwc`; con el repo público, no lo uses sin quitar antes el acceso de los forks.
- Fusionar: con `code-review` limpio y CI en verde.
  - Interfaz o pruebas que no tocan `supabase/`: sin esperar el e2e; corre en `main` después, como red de seguridad. Si el CI va lento, verifica aquí lint, test y build con `main`.
  - Migraciones, permisos o datos de menores: esperan su e2e completo y el OK de Juamp. El merge a `main` aplica las migraciones en producción.
  - `gh pr merge N --squash`, sin `--delete-branch` (se cuelga con los worktrees).
- Con varias sesiones a la vez, actualiza con `git fetch origin main && git merge --ff-only origin/main`, no con `git pull`.
- Antes de abrir un PR, revisa el diff con el skill `code-review` y corrige lo que encuentre. Para revisar un PR de Carlos: `code-review` con su número; lo que no se arregle en el PR va a un issue.
- No hagas commit, push ni PR sin que lo pidan.
