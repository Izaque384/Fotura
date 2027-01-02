-- Isolated test database only. Run against the minimal tables and both triggers.
begin;
do $test$
declare
  gid uuid := gen_random_uuid();
  owner_id uuid := gen_random_uuid();
  revision timestamptz := now();
  payment text;
  signature text := 'public.fotura_reabrir_selecao(uuid,uuid,timestamptz)';
begin
  assert not has_function_privilege('anon',signature,'execute');
  assert not has_function_privilege('authenticated',signature,'execute');
  assert has_function_privilege('service_role',signature,'execute');
  insert into public.galerias(id,user_id,projeto_id,prova,etapa)
    values(gid,owner_id,gen_random_uuid(),true,'preparando_entrega');
  insert into public.selecoes(galeria,fotos,comentarios,finalizada,atualizado_em)
    values(gid::text,array['a.jpg'],'{"a.jpg":"manter"}',true,revision);

  assert public.fotura_reabrir_selecao(gid,gen_random_uuid(),revision)='unavailable';
  assert public.fotura_reabrir_selecao(gid,owner_id,revision-interval '1 second')='changed';
  update public.galerias set entrega_publicada_em=now() where id=gid;
  assert public.fotura_reabrir_selecao(gid,owner_id,revision)='published';
  update public.galerias set entrega_publicada_em=null, etapa='entrega' where id=gid;
  assert public.fotura_reabrir_selecao(gid,owner_id,revision)='published';
  update public.galerias set etapa='preparando_entrega' where id=gid;
  foreach payment in array array['pago','pendente','aguardando_pix'] loop
    insert into public.vendas_fotos(galeria,provedor,status,expira_em)
      values(gid,'pix_direto',payment,now()+interval '1 hour');
    assert public.fotura_reabrir_selecao(gid,owner_id,revision)='pix';
    delete from public.vendas_fotos where galeria=gid;
  end loop;
  assert not exists(select from public.produto_eventos where entidade_id=gid::text);
  insert into public.vendas_fotos(galeria,provedor,status,expira_em)
    values(gid,'pix_direto','aguardando_pix',now()-interval '1 minute');
  assert public.fotura_reabrir_selecao(gid,owner_id,revision)='ok';
  assert public.fotura_reabrir_selecao(gid,owner_id,revision)='changed';
  assert (select not finalizada and fotos=array['a.jpg'] and comentarios='{"a.jpg":"manter"}'::jsonb
    from public.selecoes where galeria=gid::text);
  assert (select etapa='prova' from public.galerias where id=gid);
  assert (select count(*)=1 from public.produto_eventos where evento='selection_reopened' and entidade_id=gid::text);
  update public.selecoes set finalizada=true, fotos=array['a.jpg','b.jpg'] where galeria=gid::text;
  assert (select etapa='selecao_finalizada' from public.galerias where id=gid);
end;
$test$;
rollback;
