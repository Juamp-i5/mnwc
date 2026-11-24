# Decisiones técnicas — Mythical Northwest Carnaval

> Copia del Project de claude.ai (23 nov 2026). Si cambia allá, actualízala aquí.

## Alcance de la primera versión (decidido 23 nov 2026)

- Incluye: cuentas y perfiles, equipos, torneos y scrims.
- Fuera de la v1: fichajes, inhouse, ladder SoloQ, buscar duo, mensajes (salvo lo mínimo para torneos/scrims).
- Región inicial: solo LAN.
- Moneda: USD para inscripciones y premios.
- Pagos: inscripciones cobradas dentro de la plataforma desde la v1 (pasarela integrada).

## Reglas de negocio decididas (doc "Dudas de negocio para Carlos", 23 nov 2026)

- El capitán paga la inscripción de todo el equipo.
- Monto de inscripción: depende de cada torneo.
- La comisión de la pasarela la pagan los equipos (se suma a la cuota).
- Un equipo solo queda inscrito cuando paga (pago al inscribirse).
- Los equipos no se pueden dar de baja (sin reembolso por baja).
- Bolsa: cada torneo elige fija o variable. % bolsa/org en bolsa variable: por ver.
- Bolsa fija: el torneo tiene mínimo de equipos; si no se llega, se cancela.
- Reparto: por ahora el 1.º lugar se lleva todo; puede cambiar después (dejar configurable).
- Premio: pago manual por fuera, al capitán; se sube comprobante.
- Torneos: los crean solo los admins por ahora.
- Un jugador puede estar en varios equipos, pero solo en uno por torneo.
- No hay edad mínima.
- Los equipos llevan logo.
- Al invitar a un jugador a un equipo, le sale una notificación dentro de la plataforma.

Las filas vacías del doc significan "se acepta la propuesta" o "aún sin respuesta"; para diseñar se usará la propuesta como supuesto.

## Stack (aprobado 23 nov 2026)

- Frontend + backend: Next.js con TypeScript
- Base de datos, auth, realtime y storage: Supabase (Postgres)
- Hosting: Vercel (web) + Supabase (datos)
- Bot de Discord (después): discord.js
- Pagos: Stripe o Mercado Pago, por decidir según moneda y países
- Brackets: evaluar brackets-manager.js (eliminación directa, doble, round robin); suizo propio

## Login (aprobado 23 nov 2026)

- Entrar con Discord y Google (proveedores integrados de Supabase), sin correo y contraseña. Facebook después.
- Riot = cuenta vinculada, no método de login al inicio.
- Prototipo con clave personal de Riot; verificación de Riot ID con ícono de invocador.
- Con el prototipo, solicitar clave de producción + RSO en el Developer Portal.
- Conectar RSO a Supabase como proveedor OAuth/OIDC personalizado.

**Pendiente:** revisar con Carlos las políticas de Riot (sin apuestas/azar; monetización requiere producto registrado y aprobado) al describir inscripciones y premios.
