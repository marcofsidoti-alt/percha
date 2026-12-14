-- ============================================================
-- PERCHA · Valoraciones con estrellas
-- Pegá TODO esto en Supabase > SQL Editor > New query > Run
-- ============================================================

-- 1) Tabla donde se guarda cada voto
create table if not exists public.valoraciones (
  id bigint generated always as identity primary key,
  marca text not null check (char_length(marca) between 1 and 60),
  estrellas smallint not null check (estrellas between 1 and 5),
  creado timestamptz not null default now()
);

-- 2) Seguridad: la página solo puede AGREGAR votos (no leerlos uno por uno, ni borrarlos ni editarlos)
alter table public.valoraciones enable row level security;

drop policy if exists "cualquiera puede votar" on public.valoraciones;
create policy "cualquiera puede votar"
  on public.valoraciones for insert
  to anon
  with check (estrellas between 1 and 5);

grant insert on public.valoraciones to anon;

-- 3) Vista pública con el promedio y la cantidad de votos de cada marca
create or replace view public.promedios as
  select marca,
         round(avg(estrellas)::numeric, 1) as promedio,
         count(*)::int as cantidad
  from public.valoraciones
  group by marca;

grant select on public.promedios to anon;
