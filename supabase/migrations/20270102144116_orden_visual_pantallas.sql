alter table public.pantallas add column orden_visual integer check (orden_visual is null or orden_visual > 0);
comment on column public.pantallas.orden_visual is 'Orden de presentación por empresa; NULL al final. No afecta programación ni reproducción.';
create function public.guardar_orden_pantallas(p_empresa_id uuid, p_ids uuid[])
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n integer := coalesce(cardinality(p_ids),0);
  total integer;
  changed integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.usuarios u where u.id=auth.uid() and u.activo is true
      and (u.es_superadmin is true or (u.rol='administrador' and u.empresa_id=p_empresa_id))
  ) then raise exception 'No tenés permiso para ordenar estas pantallas.' using errcode='42501'; end if;
  if n=0 or (select count(distinct x) from unnest(p_ids) x)<>n then
    raise exception 'El listado contiene pantallas duplicadas o inválidas.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_empresa_id::text, 20270102));
  select count(*) into total from public.pantallas where empresa_id=p_empresa_id and activo is true;
  if total<>n or exists (
    select 1 from unnest(p_ids) x where not exists (
      select 1 from public.pantallas p where p.id=x and p.empresa_id=p_empresa_id and p.activo is true)
  ) then raise exception 'El inventario cambió. Actualizá la página y volvé a ordenar.'; end if;
  update public.pantallas p set orden_visual=pos.ordinality::integer
    from unnest(p_ids) with ordinality pos(id,ordinality)
    where p.id=pos.id and p.empresa_id=p_empresa_id and p.activo is true;
  get diagnostics changed = row_count;
  if changed<>n then raise exception 'No se pudo guardar el orden completo. No se realizaron cambios.'; end if;
  return changed;
end;
$$;
revoke all on function public.guardar_orden_pantallas(uuid,uuid[]) from public, anon;
grant execute on function public.guardar_orden_pantallas(uuid,uuid[]) to authenticated;
