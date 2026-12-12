# Guía de instalación para Carlos

Para dejar MNWC funcionando en tu computadora sin saber programar. Está pensada para **Windows 11**. Calcula una o dos horas la primera vez; casi todo es esperar descargas.

Haz las secciones en orden y no pases a la siguiente hasta ver lo que dice **"Debe salir"**.

| Sección | Para qué | ¿Cuándo? |
|---|---|---|
| [1. Antes de empezar](#1-antes-de-empezar) | Palabras y requisitos | Una vez |
| [2. Cuentas y permisos](#2-cuentas-y-permisos) | Poder entrar al proyecto | Una vez |
| [3. Programas](#3-programas) | Lo que se instala | Una vez |
| [4. Descargar el proyecto](#4-descargar-el-proyecto) | Tener los archivos | Una vez |
| [5. Configurar](#5-configurar) | Conectar las piezas | Una vez |
| [6. Abrir la página](#6-abrir-la-página) | Verla funcionando | Cada día |
| [7. Apagar](#7-apagar) | Cerrar todo | Cada día |
| [8. Usar Claude](#8-usar-claude) | Pedir cambios | Cuando quieras |
| [9. Reglas de oro](#9-reglas-de-oro) | No romper nada | Siempre |
| [10. Problemas comunes](#10-problemas-comunes) | Cuando algo falla | Si hace falta |

## 1. Antes de empezar

**Palabras que vas a ver**

| Palabra | Qué es |
|---|---|
| Terminal | Ventana donde se escriben órdenes |
| Repositorio | La carpeta del proyecto, guardada en GitHub con su historial |
| Rama | Una copia para hacer cambios sin afectar lo que ya funciona |
| Pull request (PR) | Propuesta de cambios que alguien revisa antes de aceptarla |
| Local | Solo en tu computadora; nadie más lo ve |
| Remoto | Lo que está en internet, con datos reales |
| Docker | Programa que corre la base de datos en tu computadora |
| Supabase | La base de datos y el inicio de sesión |

**Requisitos**

- Windows 11 de 64 bits, actualizado. Para ver tu edición, pulsa la tecla Windows, escribe `winver` y pulsa Enter. Si dice **Home**, avísale a Juamp antes de seguir: Docker solo menciona Pro, Enterprise y Education en sus requisitos.
- 8 GB de memoria como mínimo; 16 GB es lo cómodo.
- Unos 20 GB libres en el disco.
- Poder instalar programas (cuenta de administrador).

**Cómo abrir la terminal**

1. Pulsa la tecla Windows, escribe `cmd` y abre **Símbolo del sistema**.
2. Copia una orden, pégala con clic derecho y pulsa Enter.

Usa Símbolo del sistema y no PowerShell: PowerShell a veces bloquea `npm`.

## 2. Cuentas y permisos

1. **GitHub:** crea una cuenta en [github.com](https://github.com/signup) y pásale tu usuario a Juamp.
2. **Invitación:** el repositorio es privado. Juamp te invita desde GitHub → Settings → Collaborators; acepta el correo que te llega.
3. **Claude Pro:** usa la cuenta que ya tienes. Claude Code viene incluido.
4. **Discord o Google:** con una basta para entrar a la página. Si usarás Google, pásale tu correo a Juamp para que te agregue como usuario de prueba.

No necesitas cuenta de Supabase.

**Debe salir:** puedes abrir <https://github.com/Juamp-i5/mnwc> sin error 404.

## 3. Programas

Abre Símbolo del sistema y pega **una línea a la vez**. Si Windows pide permiso, acepta.

```
winget install -e --id Git.Git
winget install -e --id GitHub.cli
winget install -e --id OpenJS.NodeJS.24
winget install -e --id Microsoft.VisualStudioCode
winget install -e --id Docker.DockerDesktop
winget install -e --id Anthropic.ClaudeCode
```

| Programa | Para qué |
|---|---|
| Git | Descargar y guardar cambios |
| GitHub CLI | Conectar tu cuenta de GitHub |
| Node.js 24 | Hacer funcionar la página. Tiene que ser la 24 |
| VS Code | Ver los archivos |
| Docker Desktop | La base de datos local |
| Claude Code | Claude dentro de la carpeta del proyecto |

**Después de instalar**

1. Reinicia la computadora.
2. Abre **Docker Desktop**, acepta sus términos y espera a que diga que está en marcha. Si pide WSL, abre Símbolo del sistema **como administrador**, escribe `wsl --install`, reinicia y vuelve a abrir Docker.
3. Abre una terminal nueva y pega:

```
git --version
node --version
docker --version
claude --version
```

**Debe salir:** cuatro números de versión, y el de Node empieza con `v24`.

## 4. Descargar el proyecto

1. Conecta tu cuenta de GitHub:

   ```
   gh auth login
   ```

   Elige **GitHub.com**, **HTTPS**, **Yes** y **Login with a web browser**. Copia el código que aparece, pégalo en el navegador y acepta.

2. Dile a Git quién eres, con tu nombre y el correo de tu cuenta de GitHub:

   ```
   git config --global user.name "Tu Nombre"
   git config --global user.email "tu-correo@ejemplo.com"
   ```

3. Descarga el proyecto y entra a su carpeta:

   ```
   cd %USERPROFILE%\Documents
   gh repo clone Juamp-i5/mnwc
   cd mnwc
   ```

4. Instala sus piezas. Tarda unos minutos; los avisos `ERESOLVE` son normales:

   ```
   npm ci
   ```

**Debe salir:** al final, `found 0 vulnerabilities` o un mensaje parecido, sin líneas que empiecen con `npm error`.

## 5. Configurar

Con Docker encendido y la terminal en la carpeta `mnwc`.

**A. Credenciales de Discord y Google**

Pídele a Juamp el archivo **`.env`** por un medio privado, nunca por un grupo ni por GitHub. Guárdalo dentro de la carpeta `supabase`. El nombre debe quedar `.env`, no `.env.txt`: en el Explorador activa Ver → Mostrar → Extensiones de nombre de archivo para comprobarlo.

**B. Encender la base de datos**

```
npx supabase start -x logflare,vector,imgproxy,edge-runtime,supavisor
```

Si pregunta si instala `supabase`, escribe `y`. La primera vez descarga varios GB.

**C. Conectar la página con la base de datos**

1. Pega:

   ```
   copy .env.example .env.local
   npx supabase status -o env
   ```

2. Abre el archivo:

   ```
   notepad .env.local
   ```

3. Cambia estas dos líneas con los valores que mostró `status`, sin comillas, y guarda:

   ```
   NEXT_PUBLIC_SUPABASE_URL=     (el valor de API_URL)
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=     (el valor de PUBLISHABLE_KEY)
   ```

**Debe salir:** la URL es `http://127.0.0.1:54321`. Si termina en `supabase.co`, **detente**: eso es el remoto.

## 6. Abrir la página

Cada vez que quieras verla:

1. Abre Símbolo del sistema y pega una línea a la vez:

   ```
   cd %USERPROFILE%\Documents\mnwc
   git switch main
   git pull
   npm ci
   npm run dev:all
   ```

   `npm run dev:all` abre Docker Desktop si está apagado, enciende la base de datos, le aplica las migraciones nuevas que trajo `git pull` y arranca la página. La primera vez tarda unos minutos.

2. Abre <http://localhost:3000> en el navegador y deja la terminal abierta.

Usa siempre `localhost`, no `127.0.0.1`: si no, la sesión no se guarda.

**Debe salir:** la portada de Mythical Northwest Carnaval. Pulsa **Entrar**, usa Discord o Google y elige tu nombre.

Tu cuenta y tus equipos de aquí son de prueba y solo existen en tu computadora.

## 7. Apagar

1. En la terminal, pulsa `Ctrl + C` y, si pregunta, escribe `S` o `Y`.
2. Apaga la base de datos; tus datos de prueba se conservan:

   ```
   npx supabase stop
   ```

3. Cierra Docker Desktop.

## 8. Usar Claude

**Abrirlo**

En otra terminal:

```
cd %USERPROFILE%\Documents\mnwc
claude
```

La primera vez inicia sesión con tu cuenta de Claude Pro. Si pregunta si confías en la carpeta, di que sí. Si ofrece conectar el servidor **supabase-mnwc**, elige **no**: no lo necesitas.

Claude ya lee las normas del proyecto (`CLAUDE.md`). Escríbele normal, en español.

**Para entender, sin cambiar nada**

- "Explícame qué hace esta página como si no supiera programar."
- "¿Qué preguntas siguen abiertas? No cambies archivos."
- "Me sale este error: (pega el error). ¿Qué significa y qué hago?"

**Para pedir un cambio**

> Quiero cambiar el texto de la portada. Crea una rama nueva, muéstrame el plan antes de tocar archivos y no hagas commit hasta que yo lo revise.

Los textos y las imágenes de la portada están en `lib/site-content.ts`.

**Para guardar un cambio que te gustó**

> Corre las pruebas. Si pasan, haz commit, push y abre un pull request. No hagas merge.

Juamp revisa el PR y lo acepta.

**Cuando pida permiso**

| Di que sí | Pregunta antes a Juamp |
|---|---|
| Leer archivos | Borrar archivos o ramas |
| Cambiar archivos que pediste | Cualquier cosa con `--remote` o `db push` |
| `npm run lint`, `npm test`, `npm run build` | `git push --force` o subir a `main` |
| Crear una rama | Mostrar o copiar archivos `.env` |

**Ahorrar uso del plan:** Claude Code y Claude comparten el límite de tu plan. Pide una cosa a la vez y escribe `/clear` al cambiar de tema.

## 9. Reglas de oro

1. **No subas cambios a `main`.** Siempre rama y PR.
2. **No compartas archivos `.env`** ni pegues llaves en chats, ni en el de Claude.
3. **No toques el proyecto remoto de Supabase.** Tiene los datos reales.
4. **No aceptes un permiso que no entiendas.** Cancela y pregunta.
5. **Si algo se rompe en local, no pasa nada.** Se puede volver a empezar.

## 10. Problemas comunes

| Qué ves | Qué hacer |
|---|---|
| `no se reconoce como un comando` | Cierra la terminal, abre otra y vuelve a probar. Si sigue, repite la sección 3 |
| `running scripts is disabled` | Estás en PowerShell; usa Símbolo del sistema |
| `failed to connect to the docker API` | Abre Docker Desktop y espera a que esté en marcha |
| Docker no arranca o pide virtualización | Pide ayuda: hay que activarla en la BIOS |
| `Data limit exceeded` al encender Supabase | Espera unos minutos y repite la orden |
| `port is already allocated` o `EADDRINUSE` | Otra ventana ya lo tiene abierto; ciérrala o reinicia la computadora |
| La página abre, pero falla al entrar | Revisa `.env.local` y que exista `supabase\.env`. Luego `npx supabase stop` y enciende de nuevo |
| Google dice `access_denied` | Juamp debe agregar tu correo como usuario de prueba |
| `redirect_uri_mismatch` | Avísale a Juamp: falta una URL en Discord o Google |
| `relation ... does not exist` | Hay cambios en la base. Pega `npx supabase db reset`. **Borra tus datos de prueba locales** |
| `git pull` dice que hay cambios sin guardar | No borres nada; pregúntale a Claude: "tengo cambios sin guardar, ¿qué son?" |

Si nada funciona, mándale a Juamp una captura completa de la terminal, **sin** mostrar archivos `.env`.

## Extra: correr las pruebas

Solo si vas a proponer cambios, con Supabase encendido:

```
npx playwright install chromium
npm test
npm run test:e2e
```

La primera línea es solo una vez. **Debe salir:** todas en `passed`.
