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
select is((select usuario from public.discord_perfiles where perfil_id = pg_temp.u(5)), 'lobo_rojo',
  'Cualquiera ve el usuario de Discord vinculado');
select is_empty(format('select 1 from public.discord_perfiles where perfil_id = %L', pg_temp.u(6)),
  'Sin Discord vinculado no hay usuario, aunque tenga otra identidad');
select is_empty(format('select 1 from public.discord_perfiles where perfil_id = %L', pg_temp.u(7)),
  'Una cuenta eliminada no muestra su Discord');
select throws_ok($$select identity_data from auth.identities$$, '42501', null,
  'El resto de la identidad sigue oculto');
reset role;

-- Al cambiar el usuario en Discord se actualiza; al desvincularlo se quita.
update auth.identities set identity_data = '{"full_name": "lobo_azul"}' where provider_id = 'd5';
select is((select usuario from public.discord_perfiles where perfil_id = pg_temp.u(5)), 'lobo_azul',
  'Sigue al usuario de Discord');
delete from auth.identities where provider_id = 'd5';
select is_empty(format('select 1 from public.discord_perfiles where perfil_id = %L', pg_temp.u(5)),
  'Al desvincular Discord, se quita');

-- Quien entra con Discord y después crea su perfil ya aparece.
insert into auth.users (id, email) values (pg_temp.u(8), 'dc8@prueba.test');
insert into auth.identities (provider_id, user_id, identity_data, provider)
values ('d8', pg_temp.u(8), '{"full_name": "nuevo_lan"}', 'discord');
insert into public.perfiles (id, nombre_usuario) values (pg_temp.u(8), 'prueba_dc8');
select is((select usuario from public.discord_perfiles where perfil_id = pg_temp.u(8)), 'nuevo_lan',
  'Al crear el perfil se copia su Discord');

-- Nadie la escribe a mano.
select pg_temp.como(8);
select throws_ok($$update public.discord_perfiles set usuario = 'falso'$$, '42501', null,
  'Un jugador no cambia su Discord a mano');
reset role;

select * from finish();
rollback;
