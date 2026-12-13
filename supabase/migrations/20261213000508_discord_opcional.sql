-- Discord opcional y solo para usuarios con sesión (decidido con Carlos,
-- 12 dic 2026; issue #70).
--
-- El usuario de Discord vinculado ya no es público: sale en el perfil solo si
-- el jugador marca «Mostrar mi Discord en mi perfil» (apagada por defecto,
-- también para las cuentas que ya existen) y solo para usuarios con sesión.
-- El contacto en scrims y duos no lee esta tabla (sale de auth.identities),
-- así que no cambia.
--
-- Al desvincular Discord, sincronizar_discord borra la fila; al volver a
-- vincularlo, la casilla empieza apagada. Al cambiar el usuario en Discord, la
-- fila se actualiza y la casilla se queda.

alter table public.discord_perfiles
  add column mostrar boolean not null default false;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

-- anon conserva el GRANT de SELECT pero se queda sin política: lee cero filas
-- en vez de un error, para que el código publicado antes de esta migración
-- (que la consulta sin sesión) no falle mientras se despliega el nuevo.
drop policy discord_perfiles_leer on public.discord_perfiles;
create policy discord_perfiles_leer on public.discord_perfiles
  for select to authenticated
  using (mostrar or perfil_id = (select auth.uid()));

-- El jugador solo cambia la casilla de su propia fila; el usuario lo siguen
-- escribiendo los triggers.
create policy discord_perfiles_mostrar on public.discord_perfiles
  for update to authenticated
  using (perfil_id = (select auth.uid()))
  with check (perfil_id = (select auth.uid()));
grant update (mostrar) on public.discord_perfiles to authenticated;
