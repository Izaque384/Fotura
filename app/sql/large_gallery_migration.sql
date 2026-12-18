-- REVIEW ONLY. Check deployed definitions against the baseline before applying.
begin;
-- R2 stage 2. REVIEW ONLY until the pilot is ready: no client media is moved.
-- Invokable exclusively by service_role after the server verifies signed R2 HEAD.

create or replace function public.registrar_foto_r2_upload_backend(
  p_user_id uuid,
  p_galeria_id uuid,
  p_variante text,
  p_nome text,
  p_bytes bigint,
  p_thumb_bytes bigint,
  p_mime_type text,
  p_etag text default null,
  p_thumb_etag text default null,
  p_largura integer default null,
  p_altura integer default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_original text;
  v_thumb text;
  v_inserted integer := 0;
  v_plan text;
  v_cap bigint;
  v_used bigint;
  v_fair jsonb;
begin
  if p_user_id is null or p_galeria_id is null
      or p_variante not in ('principal','entrega')
      or p_nome is null or length(p_nome) < 39 or length(p_nome) > 230
      or p_nome !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[A-Za-z0-9._-]+$'
      or p_bytes is null or p_bytes < 1 or p_bytes > 52428800
      or p_thumb_bytes is null or p_thumb_bytes < 1 or p_thumb_bytes > 4194304
      or p_mime_type not in ('image/jpeg','image/png','image/webp')
      or (p_largura is not null and (p_largura < 1 or p_largura > 50000))
      or (p_altura is not null and (p_altura < 1 or p_altura > 50000))
  then return false; end if;

  if not exists (
    select 1 from public.galerias g
    where g.id = p_galeria_id and g.user_id = p_user_id
      and coalesce(g.storage_limpo,false) = false
      and (p_variante='principal' or g.etapa in ('preparando_entrega','selecao_finalizada','entrega'))
  ) then return false; end if;

  v_base := p_user_id::text || '/' || p_galeria_id::text || '/';
  if p_variante='entrega' then v_base := v_base || 'entrega/'; end if;
  v_original := v_base || p_nome;
  v_thumb := v_base || 'thumbs/' || p_nome;

  -- Reject a filename already used by an original in the legacy provider.
  if exists (
    select 1 from storage.objects o
    where o.bucket_id='fotos' and o.name=v_original
      and coalesce(o.is_delete_marker,false)=false
  ) then return false; end if;


  -- Same owner lock as the Storage policy, held until transaction commit.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':billing:storage',0));
  -- Same immutable ticket after an uncertain response: never bill twice.
  if exists(select 1 from public.fotura_media_objects
    where owner_id=p_user_id and bucket='fotos' and object_key=v_original
      and bytes=p_bytes and content_type=p_mime_type and etag is not distinct from p_etag)
    and exists(select 1 from public.fotura_media_objects
    where owner_id=p_user_id and bucket='fotos' and object_key=v_thumb
      and bytes=p_thumb_bytes and etag is not distinct from p_thumb_etag)
  then return true; end if;

  select case when plano_codigo='sem_plano' then 'sem_plano'
              when status in ('active','trialing','past_due') then plano_codigo else 'gratis' end
    into v_plan from public.assinaturas where user_id=p_user_id;
  v_cap := case v_plan when 'gratis' then 1 when 'essencial' then 10
    when 'profissional' then 50 when 'studio' then 100 when 'legacy' then null else 0 end;
  if v_cap is not null then
    select armazenamento_bytes into strict v_used from public.billing_usage_backend(p_user_id);
    v_used:=v_used+public.r2_only_storage_bytes_backend(p_user_id);
    if v_used is null or v_used+p_bytes+p_thumb_bytes>v_cap*1073741824
      then raise exception 'fotura_storage_quota'; end if;
  end if;
  v_fair:=public.status_uso_justo_upload_backend(p_user_id);
  if coalesce((v_fair->>'bloqueado')::boolean,true)
     or coalesce((v_fair->>'bytes_enviados')::bigint,0)+p_bytes>coalesce((v_fair->>'limite_bytes')::bigint,0)
    then raise exception 'fotura_monthly_quota'; end if;

  -- Under a row lock, reject any upload that was not explicitly reserved
  -- for this owner/gallery or has entered expired cleanup. Registration
  -- and the reservation removal commit atomically.
  if not exists (
    select 1 from public.fotura_r2_upload_reservations q
    where q.bucket='fotos' and q.object_key=v_original
      and q.thumbnail_key=v_thumb and q.owner_id=p_user_id
      and q.state='pending' and q.expires_at > now()
    for update
  ) then return false; end if;

  insert into public.fotura_media_objects
    (bucket,object_key,owner_id,bytes,content_type,etag,verified_at)
  values ('fotos',v_original,p_user_id,p_bytes,p_mime_type,p_etag,now())
  on conflict (bucket,object_key) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted=0 then
    -- A confirmed retry must not charge a second upload or alter existing media.
    return exists (
      select 1 from public.fotura_media_objects
      where bucket='fotos' and object_key=v_original
        and owner_id=p_user_id and bytes=p_bytes and content_type=p_mime_type
    );
  end if;

  insert into public.fotura_media_objects
    (bucket,object_key,owner_id,bytes,content_type,etag,verified_at)
  values ('fotos',v_thumb,p_user_id,p_thumb_bytes,'image/jpeg',p_thumb_etag,now())
  on conflict (bucket,object_key) do nothing;

  insert into public.galeria_foto_metadata
    (galeria_id,user_id,variante,nome,largura,altura,bytes,mime_type,thumb_bytes,atualizado_em)
  values
    (p_galeria_id,p_user_id,p_variante,p_nome,p_largura,p_altura,p_bytes,p_mime_type,p_thumb_bytes,now())
  on conflict (galeria_id,variante,nome) do update set
    largura=excluded.largura,altura=excluded.altura,bytes=excluded.bytes,
    mime_type=excluded.mime_type,thumb_bytes=excluded.thumb_bytes,atualizado_em=now();

  insert into private.upload_fair_use_mensal
    (user_id,mes,bytes_enviados,arquivos_enviados,atualizado_em)
  values
    (p_user_id,date_trunc('month',now() at time zone 'UTC')::date,p_bytes,1,now())
  on conflict (user_id,mes) do update set
    bytes_enviados=private.upload_fair_use_mensal.bytes_enviados+excluded.bytes_enviados,
    arquivos_enviados=private.upload_fair_use_mensal.arquivos_enviados+1,
    atualizado_em=now();

  delete from public.fotura_r2_upload_reservations q
  where q.bucket='fotos' and q.object_key=v_original and q.owner_id=p_user_id;
  return true;
end;
$$;

revoke all on function public.registrar_foto_r2_upload_backend(
 uuid,uuid,text,text,bigint,bigint,text,text,text,integer,integer
) from public, anon, authenticated;
grant execute on function public.registrar_foto_r2_upload_backend(
 uuid,uuid,text,text,bigint,bigint,text,text,text,integer,integer
) to service_role;

-- Conta inativa usa franquias Grátis para galerias, upload e uso justo.
-- Os contadores de uploads mensais não são reiniciados no rebaixamento.
CREATE OR REPLACE FUNCTION private.billing_storage_insert_allowed(p_name text, p_metadata jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_parts text[] := storage.foldername(p_name);
  v_gallery uuid;
  v_plan text;
  v_status text;
  v_storage_limit_gb integer;
  v_current_bytes bigint;
  v_new_bytes bigint := 0;
  v_month date := date_trunc('month', now() at time zone 'UTC')::date;
  v_monthly_limit bigint;
  v_monthly_after bigint;
  v_counted text;
begin
  if v_uid is null then return false; end if;
  if array_length(v_parts,1) < 2 or v_parts[1] <> v_uid::text then return false; end if;

  begin
    v_gallery := v_parts[2]::uuid;
  exception when others then
    return false;
  end;

  if not exists (
    select 1
    from public.galerias g
    where g.id = v_gallery
      and g.user_id = v_uid
  ) then
    return false;
  end if;

  if coalesce(p_metadata->>'size','') ~ '^[0-9]+$' then
    v_new_bytes := (p_metadata->>'size')::bigint;
  elsif coalesce(p_metadata->>'contentLength','') ~ '^[0-9]+$' then
    v_new_bytes := (p_metadata->>'contentLength')::bigint;
  else
    return false;
  end if;

  if v_new_bytes <= 0 then return false; end if;

  select a.plano_codigo, a.status
    into v_plan, v_status
  from public.assinaturas a
  where a.user_id = v_uid;

  if v_plan is null or v_plan = 'sem_plano' then
    return false;
  end if;
  -- Conta inativa utiliza limites do Grátis, inclusive no Storage.
  if v_status not in ('active','trialing','past_due') then
    v_plan := 'gratis';
  end if;

  v_storage_limit_gb := case v_plan
    when 'gratis' then 1
    when 'essencial' then 10
    when 'profissional' then 50
    when 'studio' then 100
    when 'legacy' then null
    else 0
  end;

  if v_plan <> 'legacy' and coalesce(v_storage_limit_gb,0) <= 0 then
    return false;
  end if;

  select coalesce(
    (
      select o.limite_mensal_bytes
      from private.upload_fair_use_overrides o
      where o.user_id = v_uid
        and (o.expira_em is null or o.expira_em > now())
    ),
    (
      select p.limite_mensal_bytes
      from private.upload_fair_use_planos p
      where p.plano_codigo = v_plan
    )
  )
  into v_monthly_limit;

  if v_monthly_limit is null or v_monthly_limit <= 0 then
    return false;
  end if;

  if v_new_bytes > v_monthly_limit then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':billing:storage', 0));

  if v_plan <> 'legacy' then
    select armazenamento_bytes into strict v_current_bytes from public.billing_usage_backend(v_uid);
    v_current_bytes:=v_current_bytes+public.r2_only_storage_bytes_backend(v_uid);
    if v_current_bytes is null then return false; end if;
    if v_current_bytes + v_new_bytes
         > v_storage_limit_gb::bigint * 1024 * 1024 * 1024 then
      return false;
    end if;
  end if;

  v_counted := current_setting('fotura.upload_fair_use_counted', true);

  if v_counted is distinct from '1' then
    insert into private.upload_fair_use_mensal as u (
      user_id, mes, bytes_enviados, arquivos_enviados, atualizado_em
    )
    values (
      v_uid, v_month, v_new_bytes, 1, now()
    )
    on conflict (user_id, mes) do update
      set bytes_enviados = u.bytes_enviados + excluded.bytes_enviados,
          arquivos_enviados = u.arquivos_enviados + 1,
          atualizado_em = now()
      where u.bytes_enviados + excluded.bytes_enviados <= v_monthly_limit
    returning bytes_enviados into v_monthly_after;

    if v_monthly_after is null then
      return false;
    end if;

    perform set_config('fotura.upload_fair_use_counted', '1', true);
  end if;

  return true;
end;
$function$;


commit;
