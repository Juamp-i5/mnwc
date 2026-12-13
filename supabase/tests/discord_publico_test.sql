begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- El 5 entró con Discord; el 6 solo con Google; el 7 entró con Discord y
-- eliminó su cuenta.
create function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('00000000-0000-0000-0030-' || lpad(n::text, 12, '0'))::uuid $$;

create function pg_temp.como(n int default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text end, true);
  perform set_config('role', case when n is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.discord_de(n int) returns text language sql as
$$ select usuario from public.discord_perfiles where perfil_id = pg_temp.u(n) $$;

insert into auth.users (id, email)
select pg_temp.u(n), 'dc' || n || '@prueba.test' from unnest(array[5, 6, 7]) n;
insert into public.perfiles (id, nombre_usuario)
select pg_temp.u(n), 'prueba_dc' || n from unnest(array[5, 6, 7]) n;
insert into auth.identities (provider_id, user_id, identity_data, provider)
values
  ('d5', pg_temp.u(5), '{"full_name": "lobo_rojo", "email": "secreto@prueba.test"}', 'discord'),
  ('g6', pg_temp.u(6), '{"full_name": "Ana Pérez"}', 'google'),
  ('d7', pg_temp.u(7), '{"full_name": "ya_no_esta"}', 'discord');
set local role service_role;
select public.anonimizar_perfil(pg_temp.u(7));
reset role;

select pg_temp.como(null);
select is_empty($$select usuario from public.discord_perfiles$$,
  'Un anónimo no lee ningún Discord');
select throws_ok($$select identity_data from auth.identities$$, '42501', null,
  'El resto de la identidad sigue oculto');
reset role;

-- Apagado por defecto (decidido con Carlos, 12 dic 2026).
select is((select mostrar from public.discord_perfiles where perfil_id = pg_temp.u(5)), false,
  'La casilla empieza apagada');

select pg_temp.como(6);
select is(pg_temp.discord_de(5), null,
  'Con la casilla apagada, otro jugador con sesión no ve su Discord');
reset role;

select pg_temp.como(5);
select is(pg_temp.discord_de(5), 'lobo_rojo', 'El jugador siempre ve el suyo');
update public.discord_perfiles set mostrar = true where perfil_id = pg_temp.u(5);
reset role;

select pg_temp.como(6);
select is(pg_temp.discord_de(5), 'lobo_rojo',
  'Con la casilla marcada, un usuario con sesión ve su Discord');
select is(pg_temp.discord_de(6), null, 'Sin Discord vinculado no hay usuario');
select is(pg_temp.discord_de(7), null, 'Una cuenta eliminada no muestra su Discord');
update public.discord_perfiles set mostrar = false;
reset role;
select is((select mostrar from public.discord_perfiles where perfil_id = pg_temp.u(5)), true,
  'Nadie cambia la casilla de otro');

select pg_temp.como(null);
select is_empty($$select usuario from public.discord_perfiles$$,
  'Aun marcada, un anónimo no la ve');
select throws_ok($$update public.discord_perfiles set mostrar = false$$, '42501', null,
  'Un anónimo no cambia ninguna casilla');
reset role;

-- Al cambiar el usuario en Discord se actualiza y la casilla se queda.
update auth.identities set identity_data = '{"full_name": "lobo_azul"}' where provider_id = 'd5';
select is((select usuario || ' ' || mostrar from public.discord_perfiles where perfil_id = pg_temp.u(5)),
  'lobo_azul true', 'Sigue al usuario de Discord sin apagar la casilla');

select pg_temp.como(5);
update public.discord_perfiles set mostrar = false where perfil_id = pg_temp.u(5);
reset role;
select pg_temp.como(6);
select is(pg_temp.discord_de(5), null, 'Al desmarcarla deja de verse');
reset role;

-- Al desvincularlo se quita; al volver a vincularlo empieza apagada.
select pg_temp.como(5);
update public.discord_perfiles set mostrar = true where perfil_id = pg_temp.u(5);
reset role;
delete from auth.identities where provider_id = 'd5';
select is_empty(format('select 1 from public.discord_perfiles where perfil_id = %L', pg_temp.u(5)),
  'Al desvincular Discord, se quita');
insert into auth.identities (provider_id, user_id, identity_data, provider)
values ('d5b', pg_temp.u(5), '{"full_name": "lobo_verde"}', 'discord');
select is((select mostrar from public.discord_perfiles where perfil_id = pg_temp.u(5)), false,
  'Al volver a vincularlo, la casilla empieza apagada');

-- Quien entra con Discord y después crea su perfil ya aparece (para él).
insert into auth.users (id, email) values (pg_temp.u(8), 'dc8@prueba.test');
insert into auth.identities (provider_id, user_id, identity_data, provider)
values ('d8', pg_temp.u(8), '{"full_name": "nuevo_lan"}', 'discord');
insert into public.perfiles (id, nombre_usuario) values (pg_temp.u(8), 'prueba_dc8');
select pg_temp.como(8);
select is(pg_temp.discord_de(8), 'nuevo_lan', 'Al crear el perfil se copia su Discord');

-- Nadie la escribe a mano.
select throws_ok($$update public.discord_perfiles set usuario = 'falso'$$, '42501', null,
  'Un jugador no cambia su Discord a mano');
reset role;

select * from finish();
rollback;
