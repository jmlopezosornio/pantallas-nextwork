-- V22 personal invoicing: additive tables and read-only fiscal history.
create table public.fact_v22_clientes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id),
 nombre text not null check (length(trim(nombre)) between 1 and 150),
 alias text not null default '', doc_type text not null check(doc_type in ('CUIT','DNI','Sin identificar')),
 doc_number text not null default '', condicion text not null check(condicion in ('Responsable Inscripto','Monotributista','IVA exento','Consumidor final')),
 domicilio text not null default '', email text not null default '', telefono text not null default '',
 activo boolean not null default true, actualizado_en timestamptz not null default now(),
 check ((doc_type='CUIT' and doc_number ~ '^[0-9]{11}$') or (doc_type='DNI' and doc_number ~ '^[0-9]{7,8}$') or (doc_type='Sin identificar' and doc_number='' and condicion='Consumidor final')),
 check (condicion='Consumidor final' or doc_type='CUIT')
);
create unique index fact_v22_clientes_doc on public.fact_v22_clientes(owner_id,doc_type,doc_number) where doc_number<>'';
create table public.fact_v22_borradores (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id),
 datos jsonb not null check(jsonb_typeof(datos)='object' and octet_length(datos::text)<60000),
 operation_id uuid unique, archivado boolean not null default false,
 actualizado_en timestamptz not null default now()
);
create index fact_v22_borradores_owner on public.fact_v22_borradores(owner_id,actualizado_en desc);
alter table public.fact_v22_clientes enable row level security;
alter table public.fact_v22_borradores enable row level security;
revoke all on public.fact_v22_clientes, public.fact_v22_borradores from public, anon, authenticated;
grant select,insert,update on public.fact_v22_clientes to authenticated;
grant select,insert,update,delete on public.fact_v22_borradores to authenticated;
create policy v22_clientes_propios on public.fact_v22_clientes for all to authenticated
 using (owner_id=(select auth.uid()) and (select public.current_user_is_superadmin()))
 with check (owner_id=(select auth.uid()) and (select public.current_user_is_superadmin()));
create policy v22_borradores_propios on public.fact_v22_borradores for all to authenticated
 using (owner_id=(select auth.uid()) and (select public.current_user_is_superadmin()))
 with check (owner_id=(select auth.uid()) and (select public.current_user_is_superadmin()));
create function app_private.fact_v22_historial(p_desde text,p_hasta text,p_offset integer)
returns table(id uuid, "ptoVta" integer,tipo integer,numero integer,estado text,datos jsonb,respuesta jsonb)
language sql stable security definer set search_path='' as $$
 select c.id,c.punto_venta::integer,c.tipo::integer,c.numero::integer,c.estado::text,c.datos,c.respuesta
 from public.arca_prod_comprobantes c
 where c.owner_id=(select auth.uid()) and (select public.current_user_is_superadmin())
 and c.ambiente='produccion' and c.estado='APROBADO' and c.punto_venta=2 and c.tipo=11
 and (p_desde is null or replace(c.datos->>'date','-','')>=replace(p_desde,'-',''))
 and (p_hasta is null or replace(c.datos->>'date','-','')<=replace(p_hasta,'-',''))
 order by c.numero desc limit 200 offset greatest(0,coalesce(p_offset,0));
$$;
revoke all on function app_private.fact_v22_historial(text,text,integer) from public,anon;
grant execute on function app_private.fact_v22_historial(text,text,integer) to authenticated;
create function public.fact_v22_historial(p_desde text,p_hasta text,p_offset integer)
returns table(id uuid, "ptoVta" integer,tipo integer,numero integer,estado text,datos jsonb,respuesta jsonb)
language sql stable security invoker set search_path='' as $$
 select * from app_private.fact_v22_historial(p_desde,p_hasta,p_offset);
$$;
revoke all on function public.fact_v22_historial(text,text,integer) from public,anon;
grant execute on function public.fact_v22_historial(text,text,integer) to authenticated;
-- Reconcile saved drafts without changing fiscal records.
create function app_private.fact_v22_estado_borradores()
returns table(id uuid, estado text) language sql stable security definer set search_path='' as $$
 select b.id,c.estado::text from public.fact_v22_borradores b
 join public.arca_prod_comprobantes c on c.id=b.operation_id and c.owner_id=b.owner_id
 where b.owner_id=(select auth.uid()) and (select public.current_user_is_superadmin())
 and c.ambiente='produccion';
$$;
revoke all on function app_private.fact_v22_estado_borradores() from public,anon;
grant execute on function app_private.fact_v22_estado_borradores() to authenticated;
create function public.fact_v22_estado_borradores()
returns table(id uuid,estado text) language sql stable security invoker set search_path='' as $$
 select * from app_private.fact_v22_estado_borradores();
$$;
revoke all on function public.fact_v22_estado_borradores() from public,anon;
grant execute on function public.fact_v22_estado_borradores() to authenticated;
