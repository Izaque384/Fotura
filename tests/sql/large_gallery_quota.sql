-- Included by the disposable PostgreSQL 17 contract only. No remote services.
do $$begin
 if current_database()<>'fotura_r2_tests' then raise exception 'Disposable CI database required'; end if;
end$$;
create extension if not exists dblink;
create table public.assinaturas(user_id uuid primary key, plano_codigo text, status text);
create table private.upload_fair_use_planos(plano_codigo text primary key,limite_mensal_bytes bigint);
create table private.upload_fair_use_overrides(user_id uuid primary key,limite_mensal_bytes bigint,expira_em timestamptz);
create function storage.foldername(text) returns text[] language sql immutable as $$
  select string_to_array(regexp_replace($1,'/[^/]+$',''),'/')
$$;
\ir ../../supabase/migrations/20261019221000_align_plan_limits_and_free_fallback.sql
\ir ../../supabase/migrations/20261025150000_count_cinematic_videos_in_storage.sql
\ir ../../app/sql/large_gallery_migration.sql

insert into auth.users values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.assinaturas values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','gratis','active');
insert into private.upload_fair_use_planos values('gratis',2000);
insert into public.galerias(id,user_id) values('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
-- Only one original plus thumbnail can fit.
insert into storage.objects(bucket_id,name,metadata)
values('fotos','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/old/legacy.jpg',jsonb_build_object('size',1073741824-1200));
insert into public.fotura_r2_upload_reservations(bucket,object_key,thumbnail_key,owner_id,expires_at)
select 'fotos',prefix||filename,prefix||'thumbs/'||filename,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now()+interval '1 hour'
from (select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/' as prefix,
 'cccccccc-cccc-4ccc-8ccc-cccccccccccc-'||i||'.jpg' as filename from generate_series(1,3)i) q;

create function public.try_photo(i int) returns text language plpgsql as $$
begin
 if public.registrar_foto_r2_upload_backend('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','principal','cccccccc-cccc-4ccc-8ccc-cccccccccccc-'||i||'.jpg',
 1000,200,'image/jpeg') then return 'ok'; end if;
 return 'invalid';
exception when raise_exception then return sqlerrm;
end$$;
select dblink_connect('a','dbname=fotura_r2_tests user=postgres');
select dblink_connect('b','dbname=fotura_r2_tests user=postgres');
select dblink_send_query('a','select public.try_photo(1)');
select dblink_send_query('b','select public.try_photo(2)');
do $$
declare a text;b text;
begin
 select outcome into a from dblink_get_result('a') as t(outcome text);
 select outcome into b from dblink_get_result('b') as t(outcome text);
 if array[a,b] @> array['ok','fotura_storage_quota'] is not true then raise exception 'unexpected concurrent result: %, %',a,b; end if;
 if public.try_photo(case when a='ok' then 1 else 2 end)<>'ok' then raise exception 'not idempotent'; end if;
 if (select bytes_enviados from private.upload_fair_use_mensal where user_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') is distinct from 1000 then raise exception 'incorrect debit'; end if;
 update public.assinaturas set plano_codigo='essencial' where user_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 insert into private.upload_fair_use_planos values('essencial',1999);
 if public.try_photo(3)<>'fotura_monthly_quota' then raise exception 'monthly quota not enforced'; end if;
 if (select count(*) from public.fotura_media_objects where owner_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')<>2 then raise exception 'partial commit'; end if;
end$$;
select dblink_disconnect('a'), dblink_disconnect('b');
\ir ../../app/sql/large_gallery_rollback.sql
