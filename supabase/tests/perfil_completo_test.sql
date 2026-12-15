begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- Datos y ayudas. Usuarios 1 y 2.
-- ---------------------------------------------------------------------------

create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0019-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.guardar(
  p_nacionalidad text, p_servidor text, p_idiomas text, p_nacimiento text, p_celular text
) returns void language sql as $$
  select public.actualizar_datos_perfil(
    p_nacionalidad, p_servidor, p_idiomas::text[], p_nacimiento::date, p_celular) $$;

-- "nacionalidad servidor idiomas" públicos del usuario n.
create function pg_temp.publico(n int) returns text language sql stable as $$
  select concat_ws(' ', coalesce(p.nacionalidad, '-'), coalesce(p.servidor_principal, '-'),
    coalesce((select string_agg(i.idioma, ',' order by i.idioma)
      from public.perfiles_idiomas i where i.perfil_id = p.id), '-'))
  from public.perfiles p where p.id = pg_temp.u(n) $$;

create function pg_temp.ruta(n int) returns text language sql immutable as
$$ select pg_temp.u(n) || '/0b6c5d2a-1f3e-4c5b-9a7d-2e8f1c0b4a6d.png' $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'pc' || n || '@prueba.test' from generate_series(1, 2) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_pc' || n from generate_series(1, 2) n;

-- ---------------------------------------------------------------------------
-- Datos públicos y privados
-- ---------------------------------------------------------------------------

select pg_temp.como(1);
select lives_ok($$select pg_temp.guardar('MX', 'LAN', '{es,en}', '2008-05-20', '+5215512345678')$$,
  'Guarda nacionalidad, servidor, idiomas, nacimiento y celular');
select is(pg_temp.publico(1), 'MX LAN en,es', 'Los públicos quedan');
select is((select fecha_nacimiento::text || ' ' || celular from public.perfiles_privados),
  '2008-05-20 +5215512345678', 'Ve sus datos privados');

select lives_ok($$select pg_temp.guardar(null, null, '{}', null, null)$$, 'Todo es opcional');
select is(pg_temp.publico(1), '- - -', 'Y se puede quitar');
select is_empty('select * from public.perfiles_privados', 'Sin datos privados no queda fila');

select throws_ok($$select pg_temp.guardar('mex', null, '{}', null, null)$$, '23514', null,
  'La nacionalidad es un código de dos letras');
select throws_ok($$select pg_temp.guardar(null, 'XX', '{}', null, null)$$, '23503', null,
  'El servidor existe');
select throws_ok($$select pg_temp.guardar(null, null, '{klingon}', null, null)$$, '23514', null,
  'El idioma es de la lista');
select throws_ok($$select pg_temp.guardar(null, null, '{}', null, '5512345678')$$, '23514', null,
  'El celular lleva lada internacional');
select throws_ok(format('select pg_temp.guardar(null, null, %L, %L, null)', '{}', current_date + 1),
  'P0001', 'La fecha de nacimiento no puede ser futura', 'Nadie nace mañana');
select throws_ok($$select pg_temp.guardar(null, null, '{}', '1899-12-31', null)$$, '23514', null,
  'Ni antes de 1900');

select lives_ok($$select pg_temp.guardar('AR', 'LAS', '{es}', '2000-01-01', '+5491112345678')$$,
  'Vuelve a guardar');
reset role;

-- Nadie más ve los privados.
select pg_temp.como(2);
select is_empty('select * from public.perfiles_privados', 'Otro usuario no los ve');
select is(pg_temp.publico(1), 'AR LAS es', 'Pero sí los públicos');
reset role;
select pg_temp.como();
select throws_ok('select * from public.perfiles_privados', '42501', null, 'Anónimo tampoco');
select is(pg_temp.publico(1), 'AR LAS es', 'Anónimo ve los públicos');
reset role;

select is_empty($$
  select r.r, p.p from (values ('anon'), ('authenticated')) r (r)
  cross join (values ('insert'), ('update'), ('delete')) p (p)
  where has_table_privilege(r.r, 'public.perfiles_privados', p.p)
     or has_table_privilege(r.r, 'public.perfiles_idiomas', p.p)
$$, 'Nadie escribe directo en las tablas');

-- ---------------------------------------------------------------------------
-- Foto de perfil
-- ---------------------------------------------------------------------------

select pg_temp.como(1);
select throws_ok(format('select public.actualizar_avatar(%L)', pg_temp.ruta(1)), 'P0001',
  'La foto no existe', 'Sin subirla no se guarda');
insert into storage.objects (bucket_id, name) values ('avatares', pg_temp.ruta(1));
select throws_ok(format('insert into storage.objects (bucket_id, name) values (%L, %L)',
  'avatares', pg_temp.ruta(2)), '42501', null, 'No sube a la carpeta de otro');
select lives_ok(format('select public.actualizar_avatar(%L)', pg_temp.ruta(1)), 'Guarda su foto');
reset role;
select is((select avatar_ruta from public.perfiles where id = pg_temp.u(1)), pg_temp.ruta(1),
  'La foto queda en el perfil');
select pg_temp.como(2);
select throws_ok(format('select public.actualizar_avatar(%L)', pg_temp.ruta(1)), '23514', null,
  'Nadie usa la foto de otro');
reset role;

-- ---------------------------------------------------------------------------
-- Moderación: un admin quita la foto (decidido con Carlos, 12 dic 2026)
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values (pg_temp.u(98), 'admin98@prueba.test');
insert into public.perfiles (id, nombre_usuario) values (pg_temp.u(98), 'prueba_pc_admin');
insert into privado.roles_plataforma (perfil_id, rol) values (pg_temp.u(98), 'admin');

select pg_temp.como(2);
select throws_ok(format('select public.quitar_foto_perfil(%L, %L)', pg_temp.u(1), 'Ofensiva'),
  '42501', null, 'Un jugador no quita la foto de otro');
reset role;
select pg_temp.como(98);
select throws_ok(format('select public.quitar_foto_perfil(%L, %L)', pg_temp.u(1), '  '),
  'P0001', 'El motivo es obligatorio', 'Sin motivo no');
select is(public.quitar_foto_perfil(pg_temp.u(1), 'Foto ofensiva'), pg_temp.ruta(1),
  'Un admin la quita y recibe la ruta, para borrar el archivo');
select throws_ok(format('select public.quitar_foto_perfil(%L, %L)', pg_temp.u(1), 'Otra vez'),
  'P0001', 'El jugador no tiene foto', 'Sin foto no hay qué quitar');
reset role;
select is((select avatar_ruta from public.perfiles where id = pg_temp.u(1)), null,
  'El perfil queda sin foto');
select is((select concat_ws(' ', accion, antes ->> 'avatar_ruta', motivo) from privado.auditoria
  where accion = 'quitar_foto' and registro_id = pg_temp.u(1)::text),
  'quitar_foto ' || pg_temp.ruta(1) || ' Foto ofensiva', 'Queda en la auditoría');
select ok(not has_function_privilege('anon', 'public.quitar_foto_perfil(uuid, text)', 'execute'),
  'Sin sesión no se llama');

-- Vuelve a poner su foto: así «Cuenta eliminada» comprueba que se borra.
select pg_temp.como(1);
select public.actualizar_avatar(pg_temp.ruta(1));
reset role;
select is((select avatar_ruta from public.perfiles where id = pg_temp.u(1)), pg_temp.ruta(1),
  'Puede volver a poner su foto');

-- ---------------------------------------------------------------------------
-- Cuenta eliminada
-- ---------------------------------------------------------------------------

set local role service_role;
select lives_ok('select public.anonimizar_perfil(pg_temp.u(1))', 'Anonimiza a 1');
reset role;
select is(pg_temp.publico(1), '- - -', 'Se borran sus datos públicos');
select is((select avatar_ruta from public.perfiles where id = pg_temp.u(1)), null, 'Y su foto');
select is_empty(format('select 1 from public.perfiles_privados where perfil_id = %L', pg_temp.u(1)),
  'Y los privados');

select * from finish();
rollback;
