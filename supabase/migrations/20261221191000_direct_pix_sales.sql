-- Credentials are never part of public studio profiles.
create table public.pix_perfis (
 fotografo_id uuid primary key references auth.users(id) on delete cascade,
 chave text not null check(length(chave) between 1 and 77),
 preco_centavos integer not null check(preco_centavos>=100)
);
alter table public.pix_perfis enable row level security;
revoke all on public.pix_perfis from public,anon,authenticated;
grant select,insert,update,delete on public.pix_perfis to authenticated,service_role;
create policy pix_owner on public.pix_perfis for all to authenticated
 using (fotografo_id=(select auth.uid())) with check (fotografo_id=(select auth.uid()));

alter table public.vendas_fotos
 alter column stripe_conta_id drop not null,
 add column provedor text not null default 'stripe',
 add column taxa_centavos integer check(taxa_centavos between 0 and valor_total_centavos),
 add column expira_em timestamptz,
 add column informado_em timestamptz,
 add column pix_codigo text,
 drop constraint vendas_fotos_status_check,
 add constraint vendas_fotos_status_check check(status in ('pendente','pago','cancelado','falhou','aguardando_pix','recusado','expirado'));
create unique index pix_aberto on public.vendas_fotos(galeria)
 where provedor='pix_direto' and status in ('pendente','aguardando_pix');
revoke insert,update,delete on public.vendas_fotos from public,anon,authenticated;

-- A client cannot change the order while the studio checks the transfer.
create function public.proteger_selecao_pix() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.vendas_fotos where galeria=old.galeria::uuid and provedor='pix_direto'
    and (status='pendente' or (status='aguardando_pix' and expira_em>now()))) then
   raise exception 'Pedido PIX em andamento';
 end if;
 return new;
end $$;
revoke all on function public.proteger_selecao_pix() from public,anon,authenticated;
create trigger proteger_selecao_pix before update of fotos,finalizada,comentarios on public.selecoes
 for each row execute function public.proteger_selecao_pix();

-- Lock the draft first on every transition. Only the server can call this RPC.
create function public.pedido_pix(gid uuid, acao text, pedido uuid, dono uuid, codigo text, chave_atual text, preco int, quantidade int, escolhas text[])
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 s public.selecoes%rowtype;
 g public.galerias%rowtype;
 v public.vendas_fotos%rowtype;
begin
 select * into s from public.selecoes where galeria=gid::text for update;
 if not found or s.finalizada then return null; end if;
 select * into g from public.galerias where id=gid for update;
 if not found or g.etapa='entrega' or g.entrega_publicada_em is not null or not g.prova then return null; end if;
 update public.vendas_fotos set status='expirado',atualizado_em=now()
 where galeria=gid and provedor='pix_direto' and status='aguardando_pix' and expira_em<=now();
 if acao='criar' then
   if not coalesce(g.venda_extras_ativa,false) or coalesce(g.limite,0)<1 or preco is distinct from g.preco_foto_extra_centavos
     or escolhas is distinct from s.fotos or quantidade is distinct from cardinality(s.fotos)-g.limite or quantidade<1
     or not exists(select 1 from public.pix_perfis where fotografo_id=g.user_id and chave=chave_atual)
     or exists(select 1 from public.vendas_fotos where galeria=gid and provedor='pix_direto' and status in ('pendente','aguardando_pix','pago'))
     then return null; end if;
   insert into public.vendas_fotos(id,galeria,fotografo_id,fotos,qtd_incluidas,qtd_extras,valor_unitario_centavos,valor_total_centavos,moeda,status,metodo_pagamento,provedor,taxa_centavos,expira_em,pix_codigo)
   values(pedido,gid,g.user_id,s.fotos,g.limite,quantidade,preco,preco*quantidade,'brl','aguardando_pix','pix','pix_direto',0,now()+interval '24 hours',codigo);
   return pedido;
 end if;
 select * into v from public.vendas_fotos where id=pedido and galeria=gid and provedor='pix_direto' and fotografo_id=g.user_id for update;
 if not found then return null; end if;
 if acao in ('informar','cancelar') and v.status='aguardando_pix' then
   update public.vendas_fotos set status=case when acao='informar' then 'pendente' else 'cancelado' end,
    informado_em=case when acao='informar' then now() end,atualizado_em=now() where id=pedido;
 elsif acao in ('aprovar','recusar') and v.status='pendente' and dono=v.fotografo_id then
   update public.vendas_fotos set status=case when acao='aprovar' then 'pago' else 'recusado' end,
     pago_em=case when acao='aprovar' then now() end,atualizado_em=now() where id=pedido;
   if acao='aprovar' then
     if s.fotos is distinct from v.fotos then raise exception 'Seleção alterada'; end if;
     update public.selecoes set finalizada=true,atualizado_em=now() where galeria=gid::text;
   end if;
 else return null;
 end if;
 return pedido;
end $$;
revoke all on function public.pedido_pix(uuid,text,uuid,uuid,text,text,int,int,text[]) from public,anon,authenticated;
grant execute on function public.pedido_pix(uuid,text,uuid,uuid,text,text,int,int,text[]) to service_role;

select cron.schedule('fotura_expirar_pix','* * * * *',$job$
 update public.vendas_fotos set status='expirado',atualizado_em=now()
 where provedor='pix_direto' and status='aguardando_pix' and expira_em<=now()
$job$);
