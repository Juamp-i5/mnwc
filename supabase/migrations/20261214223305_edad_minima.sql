-- Edad mínima de 13 años, la que pide Riot (decidido con Carlos, 12 dic 2026).
-- Al crear el perfil, el jugador confirma con una casilla que la tiene y acepta
-- los términos; se guarda cuándo. Supuesto: no se pide la fecha de nacimiento.
--
-- Paso 1 de 2: la columna y su sello. La política de alta todavía no la exige,
-- para no romper el código publicado mientras llega el nuevo; la exige una
-- migración posterior, una vez publicado (ver el PR).
--
-- Los perfiles de antes de la regla quedan sin fecha y se siguen editando: por
-- eso la regla irá en la política de alta y no en un CHECK, que también se
-- revisaría al editarlos.

alter table public.perfiles add column edad_minima_confirmada_en timestamptz;

comment on column public.perfiles.edad_minima_confirmada_en is
  'Cuándo confirmó tener 13 años o más y aceptó los términos, con la hora de la base. Nulo en perfiles anteriores a la regla.';

-- El cliente solo dice que confirma; la hora la pone la base.
create function privado.sellar_edad_minima() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.edad_minima_confirmada_en is not null then
    new.edad_minima_confirmada_en := now();
  end if;
  return new;
end;
$$;

create trigger perfiles_sellar_edad_minima before insert on public.perfiles
  for each row execute function privado.sellar_edad_minima();

revoke execute on function privado.sellar_edad_minima()
from public, anon, authenticated, service_role;

-- Solo al crear: después no se cambia.
grant insert (edad_minima_confirmada_en) on public.perfiles to authenticated;
