-- New independent ledger; existing reproducciones, policies and player configuration untouched.
begin;
create table public.taurus_publicaciones_estimadas (
  id uuid primary key,
  pantalla_id uuid not null,
  empresa_id uuid not null,
  aceptada_en timestamptz not null,
  vigente_hasta timestamptz not null,
  duracion_ms integer not null check (duracion_ms between 1 and 7200000),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  composicion jsonb not null check (jsonb_typeof(composicion) = 'array'),
  registrada_en timestamptz not null default now(),
  constraint taurus_intervalo_valido check (vigente_hasta > aceptada_en and vigente_hasta <= aceptada_en + interval '24 hours')
);
create index taurus_publicaciones_pantalla_fecha_idx
  on public.taurus_publicaciones_estimadas(pantalla_id, aceptada_en, id);
alter table public.taurus_publicaciones_estimadas enable row level security;
revoke all on public.taurus_publicaciones_estimadas from public, anon, authenticated;
grant select on public.taurus_publicaciones_estimadas to authenticated;
grant select, insert on public.taurus_publicaciones_estimadas to service_role;
create policy taurus_publicaciones_select on public.taurus_publicaciones_estimadas
for select to authenticated using (
  exists(select 1 from public.pantallas p where p.id = pantalla_id
     and p.empresa_id = taurus_publicaciones_estimadas.empresa_id)
  and public.current_user_can_access_screen(pantalla_id)
);

-- Counts completed nominal cycles by the time of completion, not partial
-- cycles. A later publication (even an empty/black one) ends the previous one.
-- No inference before the first recorded publication or after now/expiration.
create function public.taurus_salidas_estimadas(
  p_desde timestamptz, p_hasta timestamptz, p_pantallas uuid[]
) returns table(campania_id uuid, pantalla_id uuid, salidas_estimadas bigint)
language sql stable security invoker set search_path = ''
as $$
  with versiones as (
    select t.*, lead(t.aceptada_en) over (
      partition by t.pantalla_id order by t.aceptada_en, t.id
    ) as reemplazada_en
    from public.taurus_publicaciones_estimadas t
    where t.pantalla_id = any(p_pantallas)
      and t.aceptada_en < least(p_hasta, now())
      and p_desde < p_hasta
  ), intervalos as (
    select v.*,
      greatest(v.aceptada_en,p_desde) as desde,
      least(v.vigente_hasta,coalesce(v.reemplazada_en,v.vigente_hasta),p_hasta,now()) as hasta
    from versiones v
  ), vueltas as (
    select i.*,
      floor(extract(epoch from (i.hasta-i.aceptada_en))*1000/i.duracion_ms)
      - floor(extract(epoch from (i.desde-i.aceptada_en))*1000/i.duracion_ms) as ciclos
    from intervalos i where i.hasta > i.desde
  )
  select c.id,v.pantalla_id,sum(v.ciclos * x.apariciones)::bigint
  from vueltas v
  cross join lateral jsonb_to_recordset(v.composicion) as x(campania_id uuid, apariciones integer)
  join public.campanias c on c.id=x.campania_id
  where x.apariciones between 1 and 10000
  group by c.id,v.pantalla_id
  order by c.id,v.pantalla_id;
$$;
revoke all on function public.taurus_salidas_estimadas(timestamptz,timestamptz,uuid[]) from public, anon;
grant execute on function public.taurus_salidas_estimadas(timestamptz,timestamptz,uuid[]) to authenticated, service_role;
commit;
