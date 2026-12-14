-- Fecha de nacimiento pública solo para mayores de 18 y celular visible para los
-- admins (decidido con Carlos el 12 dic 2026; el celular para admins es un
-- supuesto: igual que el correo). La edad se cuenta con el día de hoy en la zona
-- del sitio, como los contratos.

-- create or replace conserva los permisos de la función.
create or replace function privado.actualizar_datos_perfil(
  p_nacionalidad text default null, p_servidor text default null,
  p_idiomas text[] default '{}', p_fecha_nacimiento date default null,
  p_celular text default null, p_mostrar_nacimiento boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_perfil_id uuid := privado.bloquear_perfil_propio();
begin
  if p_fecha_nacimiento > current_date then
    raise exception 'La fecha de nacimiento no puede ser futura';
  end if;
  if p_mostrar_nacimiento and p_fecha_nacimiento is null then
    raise exception 'Pon tu fecha de nacimiento para mostrarla';
  end if;
  if p_mostrar_nacimiento and p_fecha_nacimiento
      > (now() at time zone 'America/Mexico_City')::date - interval '18 years' then
    raise exception 'Debes tener 18 años o más para mostrar tu fecha de nacimiento';
  end if;

  update public.perfiles p
  set nacionalidad = nullif(p_nacionalidad, ''), servidor_principal = nullif(p_servidor, ''),
      fecha_nacimiento_publica = case when p_mostrar_nacimiento then p_fecha_nacimiento end
  where p.id = v_perfil_id;

  delete from public.perfiles_idiomas i where i.perfil_id = v_perfil_id;
  insert into public.perfiles_idiomas (perfil_id, idioma)
  select distinct v_perfil_id, x from unnest(coalesce(p_idiomas, '{}')) x;

  if p_fecha_nacimiento is null and nullif(p_celular, '') is null then
    delete from public.perfiles_privados pr where pr.perfil_id = v_perfil_id;
  else
    insert into public.perfiles_privados as pr (perfil_id, fecha_nacimiento, celular)
    values (v_perfil_id, p_fecha_nacimiento, nullif(p_celular, ''))
    on conflict (perfil_id) do update set
      fecha_nacimiento = excluded.fecha_nacimiento,
      celular = excluded.celular,
      actualizado_en = now();
  end if;
end;
$$;

-- Quien era menor de 18 y la tenía visible, la deja de mostrar. Como la edad
-- solo crece, después de esto la función basta para mantener la regla.
update public.perfiles p
set fecha_nacimiento_publica = null
where p.fecha_nacimiento_publica
  > (now() at time zone 'America/Mexico_City')::date - interval '18 years';

-- Los admins leen la fila privada: el celular para contactar al jugador y la
-- fecha para comprobar su edad. El usuario sigue leyendo solo la suya.
create policy perfiles_privados_leer_admin on public.perfiles_privados
  for select to authenticated using ((select privado.es_admin()));
