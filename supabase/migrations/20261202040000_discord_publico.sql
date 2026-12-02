-- Discord en el perfil (decidido con Carlos, 1 dic 2026).
--
-- El usuario de Discord vinculado (por entrar con Discord o por vincularlo
-- desde Editar perfil) se ve en el perfil público de cada jugador, para
-- cualquiera. Sale de auth.identities: lo confirma Discord y nadie lo escribe
-- a mano. Como anónimo no ejecuta funciones (D13), se copia a una tabla de
-- solo lectura que mantienen triggers; solo se copia el usuario.

create table public.discord_perfiles (
  perfil_id uuid primary key references public.perfiles (id),
  usuario text not null,
  actualizado_en timestamptz not null default now(),
  constraint discord_perfiles_usuario_ck check (char_length(usuario) between 1 and 64)
);

-- Deja la copia igual a la identidad de Discord del usuario, si tiene perfil
-- activo; si no, la quita.
create function privado.sincronizar_discord(p_perfil_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_usuario text;
begin
  select i.identity_data ->> 'full_name' into v_usuario
  from auth.identities i
  join public.perfiles p on p.id = i.user_id
  where i.user_id = p_perfil_id and i.provider = 'discord' and p.anonimizado_en is null
  order by i.created_at
  limit 1;

  if nullif(btrim(v_usuario), '') is null then
    delete from public.discord_perfiles d where d.perfil_id = p_perfil_id;
  else
    insert into public.discord_perfiles (perfil_id, usuario)
    values (p_perfil_id, left(btrim(v_usuario), 64))
    on conflict (perfil_id) do update
      set usuario = excluded.usuario, actualizado_en = now();
  end if;
end;
$$;

create function privado.sincronizar_discord_identidad() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.provider, old.provider) = 'discord' then
    perform privado.sincronizar_discord(coalesce(new.user_id, old.user_id));
  end if;
  return null;
end;
$$;

-- El perfil se crea después de entrar: ahí ya existe la identidad. Al
-- anonimizarlo, la copia se borra.
create function privado.sincronizar_discord_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.sincronizar_discord(new.id);
  return null;
end;
$$;

create trigger identities_sincronizar_discord
  after insert or update or delete on auth.identities
  for each row execute function privado.sincronizar_discord_identidad();
create trigger perfiles_sincronizar_discord
  after insert or update of anonimizado_en on public.perfiles
  for each row execute function privado.sincronizar_discord_perfil();

-- Los que ya entraron con Discord.
insert into public.discord_perfiles (perfil_id, usuario)
select distinct on (i.user_id) i.user_id, left(btrim(i.identity_data ->> 'full_name'), 64)
from auth.identities i
join public.perfiles p on p.id = i.user_id
where i.provider = 'discord'
  and p.anonimizado_en is null
  and nullif(btrim(i.identity_data ->> 'full_name'), '') is not null
order by i.user_id, i.created_at;

-- ---------------------------------------------------------------------------
-- Seguridad (D13)
-- ---------------------------------------------------------------------------

alter table public.discord_perfiles enable row level security;
create policy discord_perfiles_leer on public.discord_perfiles
  for select to anon, authenticated using (true);
revoke all on public.discord_perfiles from public, anon, authenticated, service_role;
grant select on public.discord_perfiles to anon, authenticated, service_role;

revoke execute on function
  privado.sincronizar_discord(uuid),
  privado.sincronizar_discord_identidad(),
  privado.sincronizar_discord_perfil()
from public, anon, authenticated, service_role;
