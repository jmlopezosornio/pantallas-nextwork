  with public_fixture(id,pantalla_id,aceptada_en,vigente_hasta,duracion_ms,composicion) as (
values
 ('00000000-0000-4000-8000-000000000011'::uuid,'00000000-0000-4000-8000-000000000003'::uuid,'2026-01-01 10:00Z'::timestamptz,'2026-01-01 11:00Z'::timestamptz,60000,'[{"campania_id":"00000000-0000-4000-8000-000000000001","apariciones":4},{"campania_id":"00000000-0000-4000-8000-000000000002","apariciones":6}]'::jsonb),
 ('00000000-0000-4000-8000-000000000012'::uuid,'00000000-0000-4000-8000-000000000003'::uuid,'2026-01-01 10:10Z'::timestamptz,'2026-01-01 11:00Z'::timestamptz,60000,'[]'::jsonb)
), campaign_fixture(id) as (values ('00000000-0000-4000-8000-000000000001'::uuid),('00000000-0000-4000-8000-000000000002'::uuid)), versiones as (
    select t.*, lead(t.aceptada_en) over (
      partition by t.pantalla_id order by t.aceptada_en, t.id
    ) as reemplazada_en
    from public_fixture t
    where t.pantalla_id = any(array['00000000-0000-4000-8000-000000000003'::uuid])
      and t.aceptada_en < least('2026-01-01 11:00Z'::timestamptz, now())
      and '2026-01-01 10:00Z'::timestamptz < '2026-01-01 11:00Z'::timestamptz
  ), intervalos as (
    select v.*,
      greatest(v.aceptada_en,'2026-01-01 10:00Z'::timestamptz) as desde,
      least(v.vigente_hasta,coalesce(v.reemplazada_en,v.vigente_hasta),'2026-01-01 11:00Z'::timestamptz,now()) as hasta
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
  join campaign_fixture c on c.id=x.campania_id
  where x.apariciones between 1 and 10000
  group by c.id,v.pantalla_id
  order by c.id,v.pantalla_id;