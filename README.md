# Mythical Northwest Carnaval

Plataforma web de torneos y scrims de esports. En desarrollo.

La primera versión incluirá cuentas y perfiles, equipos, torneos y scrims para la región LAN. El alcance y las reglas están en [docs/decisiones-tecnicas.md](docs/decisiones-tecnicas.md).

## Stack

- [Next.js 16](https://nextjs.org) (App Router) y TypeScript
- [Supabase](https://supabase.com): Postgres, Auth, Realtime y Storage
- [Tailwind CSS 3](https://v3.tailwindcss.com) y [shadcn/ui](https://ui.shadcn.com)
- GitHub Actions

## Requisitos

- Node.js 24
- Docker Desktop, para usar Supabase local

## Empezar

1. Instala las dependencias:

   ```bash
   npm ci
   ```

   Las advertencias `ERESOLVE` son esperadas: algunos plugins aún no declaran soporte para ESLint 10.

2. Con Docker encendido, levanta Supabase:

   ```bash
   npx supabase start
   ```

   Si Docker tiene poca memoria, omite lo que no se usa:

   ```bash
   npx supabase start -x logflare,vector,imgproxy,edge-runtime,supavisor
   ```

3. Copia `.env.example` a `.env.local` y completa los valores con los que muestra `npx supabase status`:

   | Variable | Valor |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | URL de la API |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Llave *publishable* |

   Nunca pongas la llave secreta en una variable `NEXT_PUBLIC_`.

4. Para entrar con Discord o Google, crea `supabase/.env` (git lo ignora) y reinicia Supabase con `npx supabase stop` y `start`:

   ```
   SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID=
   SUPABASE_AUTH_EXTERNAL_DISCORD_SECRET=
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=
   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=
   ```

   La URL de retorno en ambos proveedores es `http://127.0.0.1:54321/auth/v1/callback`.

5. Inicia la app en [localhost:3000](http://localhost:3000):

   ```bash
   npm run dev
   ```

Studio queda en [127.0.0.1:54323](http://127.0.0.1:54323) y los correos de prueba en [127.0.0.1:54324](http://127.0.0.1:54324). Para apagar Supabase: `npx supabase stop`.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run lint` | ESLint |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run build` | Build de producción y revisión de tipos |
| `npm start` | Sirve el build |

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `app/` | Rutas |
| `components/` | Componentes; primitivas en `components/ui/` |
| `lib/supabase/` | Clientes de Supabase y sesión |
| `supabase/` | Configuración del CLI y migraciones |
| `docs/` | Decisiones y preguntas abiertas |

## Contribuir

- Trabaja en una rama y abre un pull request; el CI corre lint, pruebas y build, y prueba la base de datos.
- Commits en español con [Conventional Commits](https://www.conventionalcommits.org/es/).
- Cambia el esquema solo con migraciones, probadas antes en local.
- Las normas completas están en [CLAUDE.md](CLAUDE.md) y lo que falta por decidir, en [docs/preguntas-abiertas.md](docs/preguntas-abiertas.md).

## Claude Code (opcional)

- `.mcp.json` conecta al proyecto de Supabase en solo lectura; inicia sesión con `/mcp`.
- `mnwc-base-datos` ya viene en `.claude/skills/`. Las skills externas están en `.agents/skills/`; enlázalas con `npx skills experimental_install`.
