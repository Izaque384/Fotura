create table private.project_cover_grants (
  project_id uuid primary key references public.galeria_projetos(id) on delete cascade,
  gallery_id uuid not null references public.galerias(id) on delete cascade,
  owner_id uuid not null,
  filename text not null
);
revoke all on private.project_cover_grants from public, anon, authenticated;
create index project_cover_grants_owner on private.project_cover_grants(owner_id);

create function private.sync_project_cover_grant() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  uid uuid;
  pid uuid;
  eligible boolean;
begin
  if tg_table_name='perfis' then
    uid:=new.id;
    if not coalesce(new.hero_galeria_ativo and new.hero_foto_capa_ativo,false) then
      delete from private.project_cover_grants where owner_id=uid;
      return new;
    end if;
  else
    uid:=new.user_id;
  end if;
  select exists(select 1 from public.assinaturas a where a.user_id=uid
    and a.status in ('active','trialing','past_due') and a.plano_codigo in ('profissional','studio','legacy')) into eligible;
  if tg_table_name='galeria_projetos' then
    pid:=new.id;
    if tg_op='UPDATE' and (old.capa_galeria_id,old.capa_arquivo,old.user_id)
        is not distinct from (new.capa_galeria_id,new.capa_arquivo,new.user_id) then return new; end if;
    if not eligible and new.capa_arquivo is not null and new.capa_galeria_id is not null
       and exists(select 1 from private.project_cover_grants where project_id=pid) then
      raise exception 'Recurso disponível a partir do plano Profissional. A capa preservada não pode ser substituída.' using errcode='42501';
    end if;
    delete from private.project_cover_grants where project_id=pid;
  end if;
  if eligible then
    insert into private.project_cover_grants
    select p.id,g.id,p.user_id,p.capa_arquivo from public.galeria_projetos p
    join public.perfis f on f.id=p.user_id and f.hero_galeria_ativo and f.hero_foto_capa_ativo
    join public.galerias g on g.id=p.capa_galeria_id and g.projeto_id=p.id and g.user_id=p.user_id and g.visivel
    where p.user_id=uid and (pid is null or p.id=pid) and p.capa_arquivo<>''
    on conflict(project_id) do nothing;
  end if;
  return new;
end $$;
revoke all on function private.sync_project_cover_grant() from public,anon,authenticated;
create trigger sync_cover_grant after insert or update of capa_galeria_id,capa_arquivo,user_id on public.galeria_projetos
for each row execute function private.sync_project_cover_grant();
create trigger sync_cover_grant after insert or update of hero_galeria_ativo,hero_foto_capa_ativo on public.perfis
for each row execute function private.sync_project_cover_grant();
create trigger sync_cover_grant after insert or update of plano_codigo,status on public.assinaturas
for each row execute function private.sync_project_cover_grant();

insert into private.project_cover_grants
select p.id,g.id,p.user_id,p.capa_arquivo from public.galeria_projetos p
join public.perfis f on f.id=p.user_id and f.hero_galeria_ativo and f.hero_foto_capa_ativo
join public.galerias g on g.id=p.capa_galeria_id and g.projeto_id=p.id and g.user_id=p.user_id and g.visivel
join public.assinaturas a on a.user_id=p.user_id and a.status in ('active','trialing','past_due')
and a.plano_codigo in ('profissional','studio','legacy') where p.capa_arquivo<>'';

create function public.preserved_project_cover(pid uuid, uid uuid)
returns table(gallery_id uuid,filename text) language sql stable security definer set search_path='' as $$
  select c.gallery_id,c.filename from private.project_cover_grants c
  join public.galeria_projetos p on p.id=c.project_id and p.user_id=c.owner_id and p.capa_galeria_id=c.gallery_id and p.capa_arquivo=c.filename
  join public.galerias g on g.id=c.gallery_id and g.user_id=c.owner_id and g.projeto_id=c.project_id and g.visivel
  join public.perfis f on f.id=c.owner_id and f.hero_galeria_ativo and f.hero_foto_capa_ativo
  where c.project_id=pid and c.owner_id=uid;
$$;
revoke all on function public.preserved_project_cover(uuid,uuid) from public,anon,authenticated;
grant execute on function public.preserved_project_cover(uuid,uuid) to service_role;
