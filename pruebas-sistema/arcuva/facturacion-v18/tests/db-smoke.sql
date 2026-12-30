-- ONLY against an isolated disposable local Supabase database, with reviewed schema applied.
-- Never execute this file in Pantallas. Fixtures are rolled back as additional defense.
begin;
do $$
declare u uuid := gen_random_uuid(); a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
begin
 insert into auth.users(id) values(u);
 insert into public.arca_homo_v18_comprobantes(id,owner_id,ambiente,emisor,punto_venta,tipo,numero,datos)
 values(a,u,'homologacion','00000000000',1,11,2,'{}');
 begin
  insert into public.arca_homo_v18_comprobantes(id,owner_id,ambiente,emisor,punto_venta,tipo,numero,datos)
  values(b,u,'homologacion','00000000000',1,11,2,'{}');
  raise exception 'FAIL: duplicate reservation accepted';
 exception when unique_violation then null; end;
 begin
  insert into public.arca_homo_v18_comprobantes(id,owner_id,ambiente,emisor,punto_venta,tipo,numero,datos)
  values(b,u,'homologacion','00000000000',1,11,3,'{}');
  raise exception 'FAIL: another number allowed while unresolved';
 exception when unique_violation then null; end;
 update public.arca_homo_v18_comprobantes set estado='RECHAZADO',respuesta='{"estado":"RECHAZADO"}' where id=a;
 insert into public.arca_homo_v18_comprobantes(id,owner_id,ambiente,emisor,punto_venta,tipo,numero,datos)
 values(b,u,'homologacion','00000000000',1,11,2,'{}');
 update public.arca_homo_v18_comprobantes set estado='ERROR',respuesta='{"estado":"ERROR"}' where id=b;
 begin
  update public.arca_homo_v18_comprobantes set estado='RECHAZADO',respuesta='{"estado":"RECHAZADO"}' where id=b;
  raise exception 'FAIL: uncertain attempt released';
 exception when raise_exception then
  if SQLERRM like 'FAIL:%' then raise; end if;
 end;
 update public.arca_homo_v18_comprobantes set estado='APROBADO',respuesta='{"estado":"APROBADO","cae":"00000000000001","vencimiento":"20270109"}' where id=b;
 begin
  update public.arca_homo_v18_comprobantes set estado='ERROR',respuesta='{"estado":"ERROR"}' where id=b;
  raise exception 'FAIL: definitive state overwritten';
 exception when raise_exception then
  if SQLERRM like 'FAIL:%' then raise; end if;
 end;
 if has_table_privilege('anon','public.arca_homo_v18_comprobantes','SELECT')
 or has_table_privilege('authenticated','public.arca_homo_v18_comprobantes','INSERT')
 or has_table_privilege('authenticated','public.arca_homo_v18_comprobantes','UPDATE')
 or has_table_privilege('service_role','public.arca_homo_v18_comprobantes','DELETE') then
  raise exception 'FAIL: unexpected privilege';
 end if;
 raise notice 'PASS: unique reservation, rejected reuse, uncertain lock, final state, grants';
end $$;
rollback;
