-- Catálogo de conceptos V22. Código 001 reservado al texto libre.
create table public.fact_v22_conceptos (
 owner_id uuid not null default auth.uid() references auth.users(id),
 codigo integer not null check(codigo between 101 and 999999),
 descripcion text not null check(length(trim(descripcion)) between 1 and 250),
 activo boolean not null default true,
 actualizado_en timestamptz not null default now(),
 primary key(owner_id,codigo)
);
alter table public.fact_v22_conceptos enable row level security;
revoke all on public.fact_v22_conceptos from public, anon, authenticated;
grant select,insert,update on public.fact_v22_conceptos to authenticated;
create policy v22_conceptos_propios on public.fact_v22_conceptos for all to authenticated
 using (owner_id=(select auth.uid()) and (select public.current_user_is_superadmin()))
 with check (owner_id=(select auth.uid()) and (select public.current_user_is_superadmin()));
