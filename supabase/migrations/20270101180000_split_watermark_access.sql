-- AFTER handles both arms of INSERT ... ON CONFLICT without treating edits as first activations.
create or replace function private.check_fotura_feature_access() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner_key uuid;
  required_rank int := 0;
  actual_rank int;
  before_cfg jsonb;
  cfg jsonb;
  defaults jsonb := '{"align":"inherit","font":"editorial","height":0,"shade":0,"x":50,"y":50}';
  k text;
begin
  if tg_table_name = 'perfis' then
    owner_key := new.id;
    if new.hero_galeria_ativo and not coalesce(old.hero_galeria_ativo,false) then required_rank := 1; end if;
    if new.hero_foto_capa_ativo and not coalesce(old.hero_foto_capa_ativo,false) then required_rank := 2; end if;
    if new.configs #>> '{portfolio,published}' = 'true' and
       old.configs #>> '{portfolio,published}' is distinct from 'true' then required_rank := 3; end if;
  else
    owner_key := new.user_id;
    -- Same compact logo prefix as readWatermark. Plain legacy labels are text.
    if new.watermark_ativo and new.watermark_texto ~ '^wm1:l[rci][pmg]:'
       and not (coalesce(old.watermark_ativo,false)
                and coalesce(old.watermark_texto ~ '^wm1:l[rci][pmg]:',false)) then
      required_rank := 1;
      if tg_table_name = 'galerias' then
        if exists(select 1 from public.galeria_projetos p where p.id=new.projeto_id
          and p.user_id=owner_key and p.watermark_ativo
          and p.watermark_texto ~ '^wm1:l[rci][pmg]:') then required_rank := 0; end if;
      end if;
    end if;
    if tg_table_name = 'galeria_projetos' then
      before_cfg := coalesce(old.abertura_config,'{}');
      cfg := coalesce(new.abertura_config,'{}');
      if cfg->>'ativo'='true' and (before_cfg->>'ativo' is distinct from 'true'
          or coalesce(cfg->>'fundo','fotos') <> coalesce(before_cfg->>'fundo','fotos')) then
        required_rank := case when cfg->>'fundo'='video' then 3 else 1 end;
      end if;
      if nullif(cfg->>'video','') is not null and cfg->>'video' is distinct from before_cfg->>'video' then required_rank := 3; end if;
      foreach k in array array['align','font','height','shade','x','y'] loop
        if coalesce(cfg->'appearance'->k, defaults->k) is distinct from coalesce(before_cfg->'appearance'->k, defaults->k)
           and cfg->'appearance'->k is distinct from defaults->k and cfg->'appearance'->k is not null then
          required_rank := greatest(required_rank,case when k in ('x','y','shade') then 2 else 1 end);
        end if;
      end loop;
    end if;
  end if;
  if required_rank = 0 then return new; end if;
  select case when a.plano_codigo in ('studio','legacy') then 3 when a.plano_codigo='profissional' then 2
    when a.plano_codigo='essencial' then 1 else 0 end into actual_rank
    from public.assinaturas a where a.user_id=owner_key and a.status in ('active','trialing','past_due');
  if coalesce(actual_rank,0)<required_rank then
    raise exception 'Recurso disponível a partir do plano %.', (array['Essencial','Profissional','Studio'])[required_rank] using errcode='42501';
  end if;
  return new;
end;
$$;
drop trigger check_feature_access on public.galeria_projetos;
drop trigger check_feature_access on public.galerias;
create trigger check_feature_access after insert or update of watermark_ativo,watermark_texto,abertura_config on public.galeria_projetos
for each row execute function private.check_fotura_feature_access();
create trigger check_feature_access after insert or update of watermark_ativo,watermark_texto on public.galerias
for each row execute function private.check_fotura_feature_access();
