-- Only the server supplies p_owner, from the validated access token.
create function public.fotura_reabrir_selecao(
  p_gallery uuid, p_owner uuid, p_revision timestamptz
) returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  s public.selecoes%rowtype;
  g public.galerias%rowtype;
begin
  -- Same lock order as pedido_pix and the selection finalization trigger.
  select * into s from public.selecoes
    where galeria = p_gallery::text for update;
  if not found then return 'unavailable'; end if;
  select * into g from public.galerias
    where id = p_gallery and user_id = p_owner for update;
  if not found then return 'unavailable'; end if;
  if g.entrega_publicada_em is not null or g.etapa = 'entrega' then
    return 'published';
  end if;
  if g.prova is not true or g.etapa not in ('prova','selecao_finalizada','preparando_entrega')
    or s.finalizada is not true or s.atualizado_em is distinct from p_revision then
    return 'changed';
  end if;
  if exists (
    select from public.vendas_fotos
    where galeria = p_gallery and provedor = 'pix_direto'
      and (status in ('pago','pendente') or (status = 'aguardando_pix' and expira_em > now()))
  ) then return 'pix'; end if;

  update public.selecoes set finalizada = false, atualizado_em = clock_timestamp()
    where galeria = p_gallery::text;
  update public.galerias set etapa = 'prova' where id = p_gallery;
  insert into public.produto_eventos(user_id, evento, rota, entidade, entidade_id, detalhes)
    values (p_owner, 'selection_reopened', '/dashboard/projetos/' || g.projeto_id::text,
            'galeria', p_gallery::text, jsonb_build_object('etapa_anterior',g.etapa,'canal','painel'));
  return 'ok';
end;
$$;

revoke all on function public.fotura_reabrir_selecao(uuid,uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.fotura_reabrir_selecao(uuid,uuid,timestamptz) to service_role;
