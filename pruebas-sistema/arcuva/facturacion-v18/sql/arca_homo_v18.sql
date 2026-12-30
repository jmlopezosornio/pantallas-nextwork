-- Reviewed SQL, not yet applied. Execute as a dedicated migration only after approval.
begin;
create table public.arca_homo_v18_comprobantes (
 id uuid primary key,
 owner_id uuid not null references auth.users(id),
 ambiente text not null check (ambiente = 'homologacion'),
 emisor text not null check (emisor ~ '^[0-9]{11}$'),
 punto_venta integer not null check (punto_venta between 1 and 99999),
 tipo integer not null check (tipo = 11),
 numero integer not null check (numero between 1 and 99999999),
 estado text not null default 'PENDIENTE' check (estado in ('PENDIENTE','APROBADO','RECHAZADO','ERROR')),
 datos jsonb not null check (jsonb_typeof(datos)='object'),
 respuesta jsonb check (respuesta is null or jsonb_typeof(respuesta)='object'),
 creado_en timestamptz not null default now(),
 actualizado_en timestamptz not null default now(),
 constraint arca_homo_v18_respuesta_estado check (
  (estado='PENDIENTE' and respuesta is null) or
  (estado<>'PENDIENTE' and respuesta is not null and coalesce(respuesta->>'estado','')=estado
   and case when estado='APROBADO' then coalesce(respuesta->>'cae','') ~ '^[0-9]{14}$' and coalesce(respuesta->>'vencimiento','') ~ '^[0-9]{8}$'
    else not (respuesta ? 'cae') end)
 )
);
-- A rejected attempt is preserved, but does not consume an authorized invoice number.
create unique index arca_homo_v18_numero_uq on public.arca_homo_v18_comprobantes
 (ambiente,emisor,punto_venta,tipo,numero) where estado <> 'RECHAZADO';
-- Uncertain work must be resolved before another number can be issued in the same series.
create unique index arca_homo_v18_pendiente_uq on public.arca_homo_v18_comprobantes
 (ambiente,emisor,punto_venta,tipo) where estado in ('PENDIENTE','ERROR');
create index arca_homo_v18_owner_fecha on public.arca_homo_v18_comprobantes(owner_id,creado_en desc);
alter table public.arca_homo_v18_comprobantes enable row level security;
revoke all on public.arca_homo_v18_comprobantes from public, anon, authenticated, service_role;
grant select,insert,update on public.arca_homo_v18_comprobantes to service_role;
-- No browser policies, and not even service_role can ordinarily DELETE an invoice.
create function public.arca_homo_v18_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.estado<>'PENDIENTE' or new.respuesta is not null then
   raise exception 'La reserva debe comenzar PENDIENTE';
  end if;
  return new;
 end if;
 if (new.id,new.owner_id,new.ambiente,new.emisor,new.punto_venta,new.tipo,new.numero,new.datos,new.creado_en)
   is distinct from (old.id,old.owner_id,old.ambiente,old.emisor,old.punto_venta,old.tipo,old.numero,old.datos,old.creado_en) then
  raise exception 'Identidad y datos de la reserva son inmutables';
 end if;
 if not ((old.estado='PENDIENTE' and new.estado in ('APROBADO','RECHAZADO','ERROR')) or
         (old.estado='ERROR' and new.estado='APROBADO')) then
  raise exception 'Transición no permitida';
 end if;
 new.actualizado_en=now();
 return new;
end $$;
revoke all on function public.arca_homo_v18_guard() from public,anon,authenticated;
create trigger arca_homo_v18_guard_trg before insert or update on public.arca_homo_v18_comprobantes
 for each row execute function public.arca_homo_v18_guard();
commit;
