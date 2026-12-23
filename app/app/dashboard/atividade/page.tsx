"use client";

import { EmptyState } from "../../components/PanelKit";
import {PanelLoading} from "../../components/PanelKit";
import { activityFeed,clientActions,type Activity as Atividade } from "../activity-feed";
import { eventTime } from "../presentation";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase-client";
import StudioSearch from "../../components/StudioSearch";
import StudioHeader from "../../components/StudioHeader";
import MenuFotografo from "../../MenuFotografo";
import { CheckIcon, GridIcon, UserIcon } from "../../components/FoturaIcons";

type Filtro = "todas" | "galeria" | "cliente" | "selecao";

const ROTULOS: Record<string, string> = {
  ...clientActions,
  galeria_criada: "Galeria criada",
  galeria_atualizada: "Galeria atualizada",
  galeria_excluida: "Galeria excluída",
  cliente_criado: "Cliente cadastrado",
  cliente_atualizado: "Cliente atualizado",
  cliente_excluido: "Cliente excluído",
  selecao_finalizada: "Seleção finalizada",
};

const CAMPOS: Record<string, string> = {
  titulo: "título",
  capa: "capa",
  prova: "modo prova",
  limite: "limite de seleção",
  prazo: "prazo",
  link_ate: "validade do link",
  senha: "senha",
  cliente: "cliente vinculado",
  storage: "armazenamento",
  nome: "nome",
  email: "e-mail",
  telefone: "telefone",
};

export default function AtividadePage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [itens, setItens] = useState<Atividade[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");

  useEffect(() => {
    let ativo = true;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) { router.replace("/login"); return; }
      try {
        const {items,partial}=await activityFeed(supabase,200);
        if(!ativo)return;
        setItens(items);
        if(partial)setErro("Parte do histórico está indisponível.");
      } catch {
        if(ativo)setErro("Não foi possível carregar o histórico de atividade agora.");
      } finally {
        if(ativo)setCarregando(false);
      }
    })();
    return () => { ativo = false; };
  }, [router, supabase]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return itens.filter((item) => {
      if (filtro !== "todas" && item.entidade !== filtro) return false;
      if (!q) return true;
      const alvo = [ROTULOS[item.acao] ?? item.acao, item.detalhes?.titulo, item.detalhes?.nome, item.ator]
        .filter(Boolean).join(" ").toLowerCase();
      return alvo.includes(q);
    });
  }, [busca, filtro, itens]);

  function dia(iso:string) {
    const date = new Date(iso);
    const today = new Date();
    if (date.toDateString() === today.toDateString()) return "Hoje";
    today.setDate(today.getDate()-1);
    return date.toDateString() === today.toDateString() ? "Ontem" : date.toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"});
  }
  function relativo(iso: string) {
    const diff = Math.max(0, Date.now() - new Date(iso).getTime());
    const min = Math.floor(diff / 60000);
    if (min < 1) return "agora";
    if (min < 60) return `há ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `há ${h} h`;
    const d = Math.floor(h / 24);
    if (d < 7) return `há ${d} dia${d === 1 ? "" : "s"}`;
    return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).replace(".", "");
  }

  function descricao(item: Atividade) {
    const nome = item.detalhes?.titulo || item.detalhes?.nome;
    if (item.acao === "selecao_finalizada") {
      const qtd = item.detalhes?.fotos ?? 0;
      return `${nome || "Galeria"} · ${qtd} foto${qtd === 1 ? "" : "s"} selecionada${qtd === 1 ? "" : "s"}`;
    }
    const campos = item.detalhes?.campos ?? [];
    if (campos.length) {
      return `${nome || "Item"} · ${campos.map((c) => CAMPOS[c] ?? c).join(", ")}`;
    }
    return nome || (item.entidade === "cliente" ? "Cliente" : "Galeria");
  }

  function ator(item: Atividade) {
    if (item.ator === "fotografo") return "Você";
    if (item.ator === "cliente") return "Cliente";
    return "Fotura";
  }

  function abrir(item: Atividade) {
    if (!item.entidade_id) return;
    if (item.entidade === "selecao") router.push(`/dashboard/selecoes?galeria=${item.entidade_id}`);
    else if (item.entidade === "galeria" && item.acao !== "galeria_excluida") router.push("/dashboard/galerias");
    else if (item.entidade === "cliente" && item.acao !== "cliente_excluido") router.push("/dashboard/clientes");
  }

  return <main className="dash mf-shift" data-studio="history">
    <MenuFotografo />
    <style>{`
      .dash{min-height:100vh;background:linear-gradient(180deg,var(--ft-bg-start) 0%,var(--ft-bg-end) 100%);color:var(--ft-text)}.body{max-width:1120px;margin:auto;padding:40px 40px 80px}.top{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;flex-wrap:wrap;margin-bottom:24px}.ey{font-size:12px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#6f76a0}.h1{font-size:30px;margin:7px 0 0}.sub{font-size:13px;color:var(--ft-text-muted);margin-top:6px}.tools{display:flex;gap:9px;align-items:center;flex-wrap:wrap}.search{width:260px;padding:10px 12px;border:1px solid var(--ft-border);border-radius:10px;background:var(--ft-surface-muted);color:var(--ft-text);font:13px inherit}.tabs{display:flex;gap:5px}.tab{border:1px solid var(--ft-border);border-radius:var(--ft-radius-control);background:var(--ft-surface);color:#9ba1b8;padding:9px 11px;font-size:var(--ft-font-sm);font-weight:600;font-family:inherit;cursor:pointer}.tab.on{color:#fff;background:linear-gradient(90deg,rgba(17,150,252,.16),rgba(93,13,250,.09));border-color:rgba(74,108,247,.35)}.card{background:linear-gradient(180deg,var(--ft-surface),var(--ft-surface-muted));border:1px solid var(--ft-border-soft);border-radius:16px;padding:8px 20px}.row{display:grid;grid-template-columns:42px minmax(0,1fr) auto;gap:14px;align-items:center;padding:16px 2px;border-bottom:1px solid #E3DEEB}.row:last-child{border-bottom:0}.icon{display:grid;place-items:center;width:38px;height:38px;border-radius:var(--ft-radius-card);display:flex;align-items:center;justify-content:center;background:#EEEAF8;border:1px solid #282a43;color:#9fb0ff;font-size:16px}.title{font-size:13px;font-weight:600;color:var(--ft-text)}.meta{font-size:var(--ft-font-sm);color:#747a96;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.right{text-align:right}.time{font-size:10px;color:#717791}.actor{font-size:var(--ft-font-xs);color:#555c78;margin-top:5px;text-transform:uppercase;letter-spacing:.7px}.click{cursor:pointer}.click:hover .title{color:#aebdff}.empty{padding:48px 16px;text-align:center;color:#6f76a0;font-size:13px}.error{margin-bottom:16px;padding:13px 15px;border:1px solid rgba(239,68,68,.25);background:rgba(239,68,68,.07);border-radius:var(--ft-radius-card);color:var(--ft-danger);font-size:13px}@media(max-width:760px){.body{padding:76px 18px 60px}.top{align-items:flex-start;flex-direction:column}.tools{width:100%}.search{width:100%}.tabs{width:100%;overflow:auto}.row{grid-template-columns:38px minmax(0,1fr)}.right{grid-column:2;text-align:left;display:flex;gap:8px;align-items:center}.icon{width:34px;height:34px}.h1{font-size:25px}}
    `}</style>
    <div className="body">
      <StudioHeader title="Atividade" description="Acompanhe suas ações e as interações dos clientes nas galerias." />
      <div className="tools"><StudioSearch value={busca} onChange={(e)=>setBusca(e.target.value)} aria-label="Buscar no histórico" placeholder="Buscar no histórico"/><div className="tabs">{(["todas","galeria","cliente","selecao"] as Filtro[]).map((f)=><button type="button" key={f} aria-pressed={filtro===f} className={"tab"+(filtro===f?" on":"")} onClick={()=>setFiltro(f)}>{f==="todas"?"Todas":f==="galeria"?"Galerias":f==="cliente"?"Clientes":"Seleções"}</button>)}</div></div>

      {(busca.trim() || filtro !== "todas") && (
        <div className="studio-filter-state">
          <span role="status">{`${filtrados.length} ${filtrados.length === 1 ? "resultado" : "resultados"}`}</span>
          <button type="button" onClick={() => { setBusca(""); setFiltro("todas"); }}>Limpar filtros</button>
        </div>
      )}
      {erro&&<div className="error" role="alert">{erro}</div>}
      <section className="card">
        {carregando&&!itens.length?<PanelLoading label="Carregando atividade…"/>:filtrados.length===0?<EmptyState kind="activity" title={itens.length?"Nenhum evento encontrado":"Sem atividade recente"} description={itens.length?"Ajuste a busca ou o filtro.":"As ações do estúdio e dos clientes aparecerão aqui."}>{itens.length?<button type="button" data-panel-action="secondary" onClick={()=>{setBusca("");setFiltro("todas")}}>Limpar filtros</button>:<button type="button" data-panel-action="secondary" onClick={()=>router.push("/dashboard/projetos")}>Ver projetos</button>}</EmptyState>:filtrados.map((item,index)=>{
          const navegavel=(item.entidade==="selecao")||(item.entidade==="galeria"&&item.acao!=="galeria_excluida")||(item.entidade==="cliente"&&item.acao!=="cliente_excluido");
          const Simbolo=item.entidade==="galeria"?GridIcon:item.entidade==="cliente"?UserIcon:CheckIcon;
          return <Fragment key={item.id}>
            {(!index || dia(item.criado_em)!==dia(filtrados[index-1].criado_em)) && <h2 className="panel-day">{dia(item.criado_em)}</h2>}
            <article className={"row"+(navegavel?" click":"")} onClick={()=>navegavel&&abrir(item)} role={navegavel?"button":undefined} tabIndex={navegavel?0:undefined} onKeyDown={(e)=>{if(navegavel&&(e.key==="Enter"||e.key===" ")){e.preventDefault();abrir(item)}}}><div className="icon" aria-hidden="true"><Simbolo size={16}/></div><div><div className="title">{ROTULOS[item.acao] ?? "Atividade registrada"}</div><div className="meta">{descricao(item)}</div></div><div className="right"><div className="time">{relativo(item.criado_em)}<span style={{display:"block",whiteSpace:"nowrap"}}>{eventTime(item.criado_em)}</span></div><div className="actor">{ator(item)}</div></div></article></Fragment>
        })}
      </section>
    </div>
  </main>;
}
