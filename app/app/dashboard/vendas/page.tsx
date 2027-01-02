"use client";
import { EmptyState } from "../../components/PanelKit";
import { ActionFeedback } from "../../components/PanelKit";
import { formatPricingAmount } from "../../../lib/pricing-markets";
import { pixOrderReference } from "../../../lib/pix-display";

import ExtrasPlanNotice from "../../components/ExtrasPlanNotice";

import {PanelLoading} from "../../components/PanelKit";
import { Metric, Metrics, PanelButton, StatusPill } from "../../components/PanelKit";
import {motion as M} from "motion/react";
import {useDirectoryMotion} from "../../StudioMotion";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import StudioSearch from "../../components/StudioSearch";
import StudioHeader from "../../components/StudioHeader";
import MenuFotografo from "../../MenuFotografo";

import FoturaDrawer from "../../components/FoturaDrawer";
import { createClient } from "../../../lib/supabase-client";
import { registrarEventoProduto } from "../../../lib/product-analytics";
import { CheckIcon, ChevronDownIcon } from "../../components/FoturaIcons";

type Venda = {
  id:string;
  galeria:string;
  fotos:string[];
  qtd_incluidas:number;
  qtd_extras:number;
  valor_unitario_centavos:number;
  valor_total_centavos:number;
  moeda:string;
  provedor:string;
  status:"aguardando_pix"|"expirado"|"recusado"|"pendente"|"pago"|"cancelado"|"falhou";
  metodo_pagamento:string|null;
  criado_em:string;
  pago_em:string|null;
};

type Filtro = "todas"|"pago"|"pendente";
const opcoesFiltro = [["todas","Todas"],["pago","Pagas"],["pendente","Pendentes"]] as [Filtro,string][];

function dinheiro(centavos:number){
  return formatPricingAmount(centavos||0,"BRL");
}
function dataCurta(valor:string|null){
  if(!valor)return "—";
  return new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"medium"}).format(new Date(valor));
}
function statusLabel(status:Venda["status"]){
  if(status==="aguardando_pix")return "Aguardando PIX";
  if(status==="recusado")return "Recusado";
  if(status==="expirado")return "Expirado";
  return status==="pago"?"Pago":status==="pendente"?"Pendente":status==="cancelado"?"Cancelado":"Falhou";
}
function descricaoStatus(v:Venda){
  if(v.status==="aguardando_pix")return "Aguardando o cliente informar o pagamento.";
  if(v.status==="recusado"||v.status==="expirado")return "Extras não liberados.";
  if(v.status==="pago"&&v.provedor==="pix_direto")return "PIX aprovado. Extras disponíveis ao publicar as finais.";
  if(v.status==="pago") return `Pagamento confirmado · ${v.qtd_extras} foto${v.qtd_extras===1?"":"s"} extra${v.qtd_extras===1?"":"s"} liberada${v.qtd_extras===1?"":"s"}`;
  if(v.status==="pendente") return "Confira o recebimento no banco e abra Detalhes.";
  if(v.status==="cancelado") return "Checkout encerrado sem pagamento. A seleção do cliente permanece salva.";
  return "O pagamento não foi concluído. A seleção não foi liberada como compra.";
}

export default function VendasPage(){
  const [free,setFree]=useState(false);
  const router=useRouter();
  const supabase=useMemo(()=>createClient(),[]);
  const [vendas,setVendas]=useState<Venda[]>([]);
  const [clientes,setClientes]=useState<Record<string,string>>({});
  const [titulos,setTitulos]=useState<Record<string,string>>({});
  const [carregando,setCarregando]=useState(true);
  const [erro,setErro]=useState("");
  const [filtro,setFiltro]=useState<Filtro>("todas");
  const [filtroAberto,setFiltroAberto]=useState(false);
  useEffect(()=>{const fora=(e:PointerEvent)=>{const alvo=e.target;if(!(alvo instanceof Element)||!alvo.closest(".filter-wrap"))setFiltroAberto(false)};const tecla=(e:KeyboardEvent)=>{if(e.key==="Escape")setFiltroAberto(false)};document.addEventListener("pointerdown",fora);window.addEventListener("keydown",tecla);return()=>{document.removeEventListener("pointerdown",fora);window.removeEventListener("keydown",tecla)}},[]);
  const [busca,setBusca]=useState("");
  const [infoAberta,setInfoAberta]=useState(false);
  const [vendaDetalhes,setVendaDetalhes]=useState<string|null>(null);

  useEffect(()=>{
    const inicial=new URLSearchParams(window.location.search).get("filtro");
    if(inicial==="pago"||inicial==="pendente") setFiltro(inicial);
  },[]);

  const lock=useRef(false);
  const [revision,refresh]=useState(0);
  useEffect(()=>{
    const update=()=>{if(!document.hidden)refresh(x=>x+1)};
    const timer=setInterval(update,30000);
    window.addEventListener("focus",update);
    return ()=>{clearInterval(timer);window.removeEventListener("focus",update)};
  },[]);
  useEffect(()=>{let ativo=true;(async()=>{
    const {data:auth}=await supabase.auth.getSession();
    const session=auth.session;
    if(!session){router.replace("/login");return}

    if(!revision)registrarEventoProduto("sales_page_view",{
      token:session.access_token,
      rota:"/dashboard/vendas",
    });

    const {data,error}=await supabase.from("vendas_fotos")
      .select("id,provedor,galeria,fotos,qtd_incluidas,qtd_extras,valor_unitario_centavos,valor_total_centavos,moeda,status,metodo_pagamento,criado_em,pago_em")
      .eq("fotografo_id",session.user.id)
      .order("criado_em",{ascending:false})
      .limit(200);
    if(!ativo||lock.current)return;
    if(error){setErro("Não foi possível carregar suas vendas agora.");setCarregando(false);return}
    const lista=(data??[]) as Venda[];
    setErro("");setVendas(lista);
    const ids=[...new Set(lista.map(v=>v.galeria))];
    if(ids.length){
      const {data:gs}=await supabase.from("galerias").select("id,titulo,cliente:clientes!galerias_cliente_id_fkey(nome),projeto:galeria_projetos!galerias_projeto_owner_fk(nome)").eq("user_id",session.user.id).in("id",ids);
      if(ativo){
        const mapa:Record<string,string>={};
        const nomes:Record<string,string>={};
        for(const g of gs??[]){
          const cliente=Array.isArray(g.cliente)?g.cliente[0]:g.cliente;
          const projeto=Array.isArray(g.projeto)?g.projeto[0]:g.projeto;
          mapa[g.id]=projeto?.nome||g.titulo||"Galeria";
          nomes[g.id]=cliente?.nome||"Cliente sem vínculo";
        }
        setClientes(nomes);
        setTitulos(mapa);
      }
    }
    if(ativo)setCarregando(false);
  })();return()=>{ativo=false}},[router,supabase,revision]);

  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [decision,setDecision]=useState<"aprovar"|"recusar"|null>(null);
  const [success,setSuccess]=useState("");

  async function decide(v:Venda){
    if(lock.current || !decision || v.status!=="pendente" || v.provedor!=="pix_direto")return;
    lock.current=true;
    setBusy(true);setNotice("");setSuccess("");
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),20000);
    try{
      const {data}=await Promise.race([
        supabase.auth.getSession(),
        new Promise<never>((_,reject)=>controller.signal.addEventListener("abort",()=>reject(Error("timeout")),{once:true}))
      ]);
      if(!data.session){setNotice("Sessão expirada. Entre novamente para conferir o pedido.");return}
      const r=await fetch("/api/vendas/checkout",{
        method:"PATCH",signal:controller.signal,
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+data.session.access_token},
        body:JSON.stringify({acao:decision,pedido:v.id,galeria:v.galeria})
      });
      const result=await r.json().catch(()=>null);
      if(!r.ok || result?.ok!==true){
        setNotice(r.status===401?"Sessão expirada. Entre novamente para conferir o pedido.":
          typeof result?.error==="string" && result.error ? result.error : "Não foi possível confirmar a alteração. Atualize a lista e confira o pedido.");
        return;
      }
      const paid=decision==="aprovar";
      setVendas(list=>list.map(item=>item.id!==v.id?item:{...item,status:paid?"pago":"recusado",pago_em:paid?new Date().toISOString():null}));
      setSuccess((paid?"PIX aprovado. Seleção confirmada com as extras. Inclua essas fotos na publicação das finais.":"Pedido recusado. O cliente já pode rever a seleção na galeria.") + (result.clienteAvisado === false ? " Não foi possível confirmar o envio do e-mail. Avise o cliente diretamente." : ""));
    }catch{
      setNotice("Não foi possível verificar o resultado. Confira sua conexão e atualize a lista antes de tentar novamente.");
    }finally{
      clearTimeout(timeout);
      setDecision(null);setBusy(false);lock.current=false;
      refresh(x=>x+1);
    }
  }
  const fx=useDirectoryMotion();
  const vendaSelecionada=vendas.find(v=>v.id===vendaDetalhes)||null;
  const [days,period]=useState(0);
  const termo=busca.trim().toLocaleLowerCase("pt-BR");
  const lista=vendas.filter(v=>(!days||Date.parse(v.pago_em||v.criado_em)>=Date.now()-days*86400000)&&(filtro==="todas"||v.status===filtro)&&(!termo||(titulos[v.galeria]||"Galeria").toLocaleLowerCase("pt-BR").includes(termo)));
  const pagas=vendas.filter(v=>v.status==="pago");
  const receita=pagas.reduce((s,v)=>s+v.valor_total_centavos,0);
  const fotos=pagas.reduce((s,v)=>s+v.qtd_extras,0);
  const pendentes=vendas.filter(v=>v.status==="pendente").length;


  return <main className="sales-page mf-shift" data-studio="sales">
    <ActionFeedback message={success} tone="success"/>
    <ActionFeedback message={notice} tone="error"/>
    <MenuFotografo onFreePlan={setFree}/>
    <style>{`
      .sales-page{min-height:100vh;box-sizing:border-box;padding:54px 5vw 84px calc(236px + 5vw);background:linear-gradient(180deg,var(--ft-bg-start) 0%,var(--ft-bg-end) 100%);color:var(--ft-text)}
      .sales-wrap{max-width:1180px;margin:auto}.sales-header{position:relative}.sales-ey{font-size:var(--ft-font-sm);font-weight:800;letter-spacing:2px;color:#6B5BAE}.sales-title-row{display:flex;align-items:center;gap:9px}.sales-h1{margin:7px 0 4px;font-size:29px;line-height:1.15;font-weight:800;letter-spacing:-.5px}.sales-sub{margin:0;color:var(--ft-text-muted);font-size:12.5px;font-weight:600;line-height:1.55}.sales-info-wrap{position:relative;display:inline-flex;align-items:center}.sales-info-btn{width:27px;height:27px;display:grid;place-items:center;border:1px solid #CFC6E3;border-radius:50%;background:var(--ft-surface);color:#5C557B;font-family:inherit;font-size:13px;font-weight:800;line-height:1;cursor:pointer;box-shadow:0 4px 12px rgba(65,52,111,.05)}.sales-info-btn:hover,.sales-info-btn.open{border-color:#B8AADB;background:#F0EBF8;color:var(--ft-accent-ink)}.sales-info-pop{position:absolute;left:0;top:calc(100% + 8px);z-index:50;width:min(360px,80vw);padding:12px 13px;border:1px solid #D8D0EA;border-radius:var(--ft-radius-card);background:var(--ft-surface);box-shadow:0 16px 34px rgba(49,42,79,.16)}.sales-info-pop strong{display:block;font-size:var(--ft-font-sm);color:#2A2F46}.sales-info-pop p{margin:5px 0 0;color:#777A90;font-size:10px;line-height:1.5}
      .sales-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0}.sales-stat,.sales-card{background:var(--ft-surface);border:1px solid var(--ft-border-soft);box-shadow:0 10px 28px rgba(65,52,111,.055)}.sales-stat{border-radius:14px;padding:16px 17px}.sales-stat strong{display:block;font-size:24px;font-weight:800;color:#272C43}.sales-stat span{display:block;margin-top:5px;font-size:10px;font-weight:600;color:#777A90}
      .sales-toolbar{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:12px}.sales-toolbar-left{display:inline-flex;align-items:center;gap:8px;flex-wrap:nowrap}.sales-search-box{position:relative;display:inline-flex;align-items:center;width:320px;max-width:100%;flex:0 0 320px}.sales-search-icon{position:absolute;left:10px;width:14px;height:14px;color:#747a96;pointer-events:none}.sales-search{width:100%;min-width:0;height:34px;padding:7px 10px 7px 31px;border:1px solid var(--ft-border);border-radius:var(--ft-radius-control);background:var(--ft-surface-muted);color:var(--ft-text);font-family:inherit;font-size:12px;font-weight:500;outline:none;box-sizing:border-box}.sales-search:focus{border-color:#BFB4D7;background:var(--ft-surface-soft)}.filter-wrap{position:relative;display:inline-flex}.filter-trigger{height:34px;display:inline-flex;align-items:center;gap:7px;padding:0 11px;border:1px solid var(--ft-border);border-radius:var(--ft-radius-control);background:var(--ft-surface);color:#555b73;font-family:inherit;font-size:var(--ft-font-sm);font-weight:700;line-height:1;cursor:pointer;white-space:nowrap}.filter-trigger:hover,.filter-trigger.open{border-color:#BFB4D7;background:var(--ft-surface-muted)}.filter-chevron{display:inline-grid;place-items:center;font-size:12px;color:var(--ft-text-muted);transform:translateY(-1px)}.filter-menu{position:absolute;left:0;top:calc(100% + 6px);z-index:40;min-width:148px;padding:5px;border:1px solid var(--ft-border);border-radius:10px;background:var(--ft-surface);box-shadow:0 12px 28px rgba(49,42,79,.13)}.filter-option{width:100%;display:flex;align-items:center;justify-content:space-between;gap:14px;border:0;border-radius:var(--ft-radius-control);background:transparent;color:#555b73;padding:8px 9px;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer;text-align:left}.filter-option:hover{background:#F0EBF7}.filter-option.on{color:var(--ft-accent-ink);background:#ECE7F6}.filter-check{display:inline-grid;place-items:center;font-size:10px}.sales-note{font-size:10px;color:#818399;font-weight:600}
      .sales-card{border-radius:16px;overflow:hidden}.sales-head,.sales-row{display:grid;grid-template-columns:minmax(220px,1.35fr) .5fr .62fr .62fr .82fr .75fr;gap:12px;align-items:center}.sales-head{padding:11px 15px;background:#F2EEF8;border-bottom:1px solid #DDD7E8;color:#74778D;font-size:var(--ft-font-xs);font-weight:800;text-transform:uppercase;letter-spacing:.8px}.sales-row{padding:14px 15px;border-bottom:1px solid #E5E0ED}.sales-row:last-child{border-bottom:0}
      .sales-title{font-size:12px;font-weight:800;color:#2A2F46}.sales-meta{font-size:var(--ft-font-xs);color:#7D8094;font-weight:600;margin-top:4px;line-height:1.45}.sales-state{margin-top:5px;color:#777A90;font-size:var(--ft-font-xs);line-height:1.45}.sales-value{font-size:12px;font-weight:800;color:#30354C}.sales-small{font-size:var(--ft-font-sm);color:#666C84;font-weight:600}.sales-pill{justify-self:start;border-radius:999px;padding:5px 8px;font-size:var(--ft-font-xs);font-weight:800;border:1px solid}.sales-pill.pago{color:var(--ft-success);background:#E9F5EF;border-color:#C9E4D5}.sales-pill.pendente{color:#97702D;background:#FBF2DB;border-color:#E8D4A0}.sales-pill.cancelado,.sales-pill.falhou{color:#945D64;background:#F8EDEE;border-color:#EACFD2}
      .sales-actions{display:flex;gap:5px;justify-content:flex-end}.sales-action{border:1px solid #D6D0E5;border-radius:var(--ft-radius-control);background:var(--ft-surface-soft);color:#555B73;padding:7px 8px;font-size:var(--ft-font-xs);font-weight:700;font-family:inherit;cursor:pointer;white-space:nowrap}.sales-action:hover{background:#EEE9F7;border-color:#C8BEE0}.sales-action.primary{border-color:#BFB4DD;color:var(--ft-accent-ink);background:#EEE8FA}
      .sales-empty{padding:46px 20px;text-align:center;color:#7A7D92;font-size:12px;font-weight:600}.sales-error{margin:16px 0;padding:10px 12px;border:1px solid #EACFD2;border-radius:10px;background:#F8EDEE;color:#945D64;font-size:var(--ft-font-sm);font-weight:700}
      @media(min-width:641px) and (max-width:980px){.sales-page{padding-left:5vw}}@media(max-width:980px){.sales-stats{grid-template-columns:1fr 1fr}.sales-head{display:none}.sales-row{grid-template-columns:1fr 1fr 1fr}.sales-row>div:first-child{grid-column:1/-1}.sales-actions{grid-column:1/-1;justify-content:flex-start}.sales-toolbar{align-items:flex-start;flex-direction:column}}
      @media(max-width:640px){.sales-page{padding:78px 12px 64px}.sales-h1{font-size:24px}.sales-stats{grid-template-columns:1fr 1fr;gap:8px}.sales-stat{padding:13px}.sales-stat strong{font-size:21px}.sales-row{grid-template-columns:1fr 1fr;padding:13px}.sales-row>div:first-child{grid-column:1/-1}.sales-row>div:nth-child(5){grid-column:1/-1}.sales-actions{display:grid;grid-template-columns:1fr 1fr;width:100%}.sales-action{min-height:42px}.sales-note{line-height:1.5}.sales-toolbar-left{width:100%;display:flex;flex-wrap:wrap}.sales-search-box{width:100%;max-width:none;flex:1 1 220px}.sales-info-pop{left:auto;right:0}.filter-wrap{width:auto;flex:none}}
      @media(max-width:390px){.sales-stats{grid-template-columns:1fr}.sales-actions{grid-template-columns:1fr}}
    `}</style>
    <M.div {...fx} className="sales-wrap">
      <StudioHeader title="Vendas" description="Acompanhe as compras de fotos extras nas galerias." info={<div className="sales-info-wrap"><button type="button" className={"sales-info-btn"+(infoAberta?" open":"")} aria-label="Informações sobre vendas" aria-expanded={infoAberta} onClick={()=>setInfoAberta(v=>!v)} onKeyDown={e=>{if(e.key==="Escape")setInfoAberta(false)}}>i</button>{infoAberta&&<div className="sales-info-pop" role="note"><strong>Confira o PIX no extrato e aprove em Detalhes.</strong><p>Sua aprovação finaliza a seleção. Publique as fotos finais com as extras para liberar o download.</p></div>}</div>} />
      {free && <ExtrasPlanNotice/>}
      <div className="sales-toolbar">
        <div className="sales-toolbar-left">
          <StudioSearch value={busca} onChange={e=>setBusca(e.target.value)} placeholder="Buscar por galeria" aria-label="Buscar vendas por galeria"/>
          <div className="filter-wrap" onKeyDown={e=>{if(e.key==="Escape"){setFiltroAberto(false);e.currentTarget.querySelector("button")?.focus()}}}><button type="button" className={"filter-trigger"+(filtroAberto?" open":"")} aria-haspopup="menu" aria-expanded={filtroAberto} onClick={()=>setFiltroAberto(v=>!v)}>{filtro === "todas" ? "Filtrar por" : opcoesFiltro.find(([id]) => id === filtro)?.[1] ?? "Filtrar por"} <span className="filter-chevron"><ChevronDownIcon size={14}/></span></button>{filtroAberto&&<div className="filter-menu" role="menu">{opcoesFiltro.map(([valor,rotulo])=><button type="button" role="menuitem" key={valor} className={"filter-option"+(filtro===valor?" on":"")} onClick={()=>{setFiltro(valor);setFiltroAberto(false)}}><span>{rotulo}</span>{filtro===valor&&<span className="filter-check"><CheckIcon size={14}/></span>}</button>)}</div>}</div>
          <select aria-label="Período de vendas" value={days} onChange={e=>period(+e.target.value)}><option value={0}>Todo o período</option><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option></select>
        </div>
        <div className="sales-note">Confira o PIX no seu banco antes de aprovar.</div>
      </div>
      <p className="sales-small">{vendas.length===200?"Resumo dos 200 pedidos mais recentes":"Resumo geral"} · Os filtros afetam apenas a lista.</p>
      <Metrics loading={carregando}>
          <Metric value={dinheiro(receita)} label="Volume bruto pago"/>
          <Metric value={pagas.length} label="Vendas confirmadas"/>
          <Metric value={fotos} label="Fotos extras vendidas"/>
          <Metric value={pendentes} label="Pagamentos pendentes"/>
        </Metrics>
      {(days>0 || busca.trim() || filtro !== "todas") && (
        <div className="studio-filter-state">
          <span role="status">{`${lista.length} ${lista.length === 1 ? "resultado" : "resultados"}`}</span>
          <button type="button" onClick={() => { period(0); setBusca(""); setFiltro("todas"); }}>Limpar filtros</button>
        </div>
      )}
      {erro&&<div className="sales-error" role="alert">{erro}</div>}
      <section className="sales-card">
        <div className="sales-head"><span>Galeria</span><span>Extras</span><span>Valor</span><span>Status</span><span>Data</span><span>Ações</span></div>
        {carregando?<PanelLoading label="Carregando vendas…"/>:lista.length===0?<EmptyState kind="sales" title={vendas.length?"Nenhuma venda encontrada":"Nenhuma venda registrada"} description={vendas.length?"Ajuste a busca ou o filtro.":"Os pedidos de fotos extras aparecerão aqui."}>{vendas.length?<button type="button" data-panel-action="secondary" onClick={()=>{period(0);setBusca("");setFiltro("todas")}}>Limpar filtros</button>:<button type="button" data-panel-action="secondary" onClick={()=>router.push("/dashboard/projetos")}>Ver projetos</button>}</EmptyState>:lista.map(v=><M.article layout={fx.initial?"position":false} className="sales-row" key={v.id}>
          <div><div className="sales-title">{titulos[v.galeria]||"Galeria"}</div><div className="sales-meta">{`${v.qtd_incluidas} ${v.qtd_incluidas===1?"incluída":"incluídas"} · ${dinheiro(v.valor_unitario_centavos)} por extra`}</div><div className="sales-state">{descricaoStatus(v)}</div></div>
          <div className="sales-small">{`${v.qtd_extras} foto${v.qtd_extras===1?"":"s"}`}</div>
          <div className="sales-value">{dinheiro(v.valor_total_centavos)}</div>
          <div><StatusPill>{statusLabel(v.status)}</StatusPill></div>
          <div className="sales-small">{dataCurta(v.pago_em||v.criado_em)}</div>
          <div className="sales-actions">
            <PanelButton className="sales-action" onClick={()=>{setDecision(null);setSuccess("");setNotice("");setVendaDetalhes(v.id)}}>{statusLabel(v.status)==="Falhou"?"Ver detalhes":"Detalhes"}</PanelButton>
            <PanelButton className="sales-action" primary={v.status==="pago"} onClick={()=>router.push(`/dashboard/selecoes?galeria=${v.galeria}`)}>Ver seleção</PanelButton>
            <PanelButton className="sales-action" onClick={()=>window.open(`/g/${v.galeria}`,"_blank","noopener,noreferrer")}>Galeria</PanelButton>
          </div>
        </M.article>)}
      </section>
    </M.div>
    {vendaSelecionada&&
      <FoturaDrawer title="Detalhes da venda" description="Informações da transação e fotos selecionadas" suspended={busy} onClose={()=>setVendaDetalhes(null)}
        footer={!busy&&<>
          <PanelButton className="ft-drawer-button" type="button" onClick={()=>{setVendaDetalhes(null);router.push("/dashboard/selecoes?galeria="+encodeURIComponent(vendaSelecionada.galeria))}}>Ver seleção</PanelButton>
          <PanelButton primary className="ft-drawer-button primary" type="button" onClick={()=>window.open("/g/"+encodeURIComponent(vendaSelecionada.galeria),"_blank","noopener,noreferrer")}>Abrir galeria <span aria-hidden="true">→</span></PanelButton>
        </>}>
        {notice&&<div>
          <PanelButton onClick={()=>{setVendaDetalhes(null);refresh(x=>x+1)}}>Atualizar lista</PanelButton>
        </div>}
        {vendaSelecionada.status==="pendente"&&vendaSelecionada.provedor==="pix_direto"&&!notice&&(
          decision?<section aria-label="Confirmação do pedido">
            <h3 className="ft-drawer-name">{decision==="aprovar"?"Confirmar recebimento do PIX?":"Recusar este pedido?"}</h3>
            <p><strong>{dinheiro(vendaSelecionada.valor_total_centavos)}</strong> de {clientes[vendaSelecionada.galeria]} no projeto {titulos[vendaSelecionada.galeria]}.</p>
            <p>{decision==="aprovar"?"Confirme somente se o valor entrou na sua conta. A seleção será finalizada com as fotos extras.":"As extras não serão liberadas. O cliente poderá rever a seleção na galeria."}</p>
            <PanelButton autoFocus disabled={busy} onClick={()=>setDecision(null)}>Cancelar</PanelButton>{" "}
            <PanelButton primary disabled={busy} onClick={()=>void decide(vendaSelecionada)}>
              {busy?"Processando…":decision==="aprovar"?"Confirmar recebimento":"Confirmar recusa"}
            </PanelButton>
          </section>:<>
            <p>Confira {dinheiro(vendaSelecionada.valor_total_centavos)} no seu banco em até 1 dia útil. Ao aprovar, inclua as extras na publicação das finais.</p>
            {titulos[vendaSelecionada.galeria]?<>
              <PanelButton primary onClick={()=>setDecision("aprovar")}>Aprovar PIX</PanelButton>{" "}
              <PanelButton onClick={()=>setDecision("recusar")}>Recusar</PanelButton>
            </>:<p role="alert">Dados do projeto indisponíveis. <PanelButton onClick={()=>refresh(x=>x+1)}>Tentar novamente</PanelButton></p>}
          </>
        )}
        <h3 className="ft-drawer-name">{titulos[vendaSelecionada.galeria]||"Galeria"}</h3>
        <div className="ft-drawer-badges">
          <StatusPill>{statusLabel(vendaSelecionada.status)}</StatusPill>
          <span className="ft-drawer-badge">{`${vendaSelecionada.qtd_extras} ${vendaSelecionada.qtd_extras===1?"foto extra":"fotos extras"}`}</span>
        </div>
        <p className="ft-drawer-description">{descricaoStatus(vendaSelecionada)}</p>
        <section className="ft-drawer-section">
          <h3>Pagamento</h3>
          <div className="ft-drawer-field"><strong>Valor bruto</strong>{dinheiro(vendaSelecionada.valor_total_centavos)}</div>
          <div className="ft-drawer-field"><strong>Preço por foto extra</strong>{dinheiro(vendaSelecionada.valor_unitario_centavos)}</div>
          <div className="ft-drawer-field"><strong>Método de pagamento</strong>{vendaSelecionada.metodo_pagamento||"Não informado"}</div>
          <div className="ft-drawer-field"><strong>Solicitado em</strong>{dataCurta(vendaSelecionada.criado_em)}</div>
          {!!vendaSelecionada.pago_em&&<div className="ft-drawer-field"><strong>Pagamento confirmado em</strong>{dataCurta(vendaSelecionada.pago_em)}</div>}
          <p className="ft-drawer-note">{vendaSelecionada.provedor==="pix_direto"?`PIX direto para você. Pedido nº ${pixOrderReference(vendaSelecionada.id).short}. Referência completa: ${pixOrderReference(vendaSelecionada.id).full}`:"Venda anterior ao PIX direto."}</p>
        </section>
        <section className="ft-drawer-section">
          <h3>Fotos da seleção ({vendaSelecionada.fotos?.length??0})</h3>
          {vendaSelecionada.fotos?.length?
            <div className="ft-drawer-list">
              {vendaSelecionada.fotos.slice(0,50).map((foto,index)=><div className="ft-drawer-item" key={index}>
                <div><strong>{foto}</strong><small>Arquivo selecionado</small></div>
              </div>)}
              {vendaSelecionada.fotos.length>50&&<p className="ft-drawer-note">Exibindo 50 arquivos. Abra a seleção para consultar a lista completa.</p>}
            </div>:
            <p className="ft-drawer-note">Nenhum nome de arquivo registrado nesta venda.</p>}
        </section>
      </FoturaDrawer>}
  </main>
}
