-- Edad mínima, paso 2 de 2 (#120; el paso 1 es el #80): la política de alta
-- exige confirmar la edad mínima. Va después de publicar el código que la
-- manda, para no romper la creación de perfiles mientras tanto.

alter policy perfiles_crear_propio on public.perfiles
  with check (id = (select auth.uid()) and edad_minima_confirmada_en is not null);
