"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase-client";

import { diasAteDataCalendario } from "../../lib/date-only";
import { inscreverPush } from "../../lib/push-client";
import MenuFotografo from "../MenuFotografo";
import StorageUsageIndicator from "./StorageUsageIndicator";
import DashboardActionCenter from "./DashboardActionCenter";
import { calcularGraficosDashboard, type ProjetoGrafico, type UnidadeGrafico } from "../../lib/dashboard-chart-data";

type Etapa="prova"|"selecao_finalizada"|"preparando_entrega"|"entrega";
type Galeria={id:string;titulo:string;projetoId:string|null;criadoEm:string|null;linkAte:string|null;prova:boolean;etapa:Etapa;capaUrl?:string};
type ProjetoRecente={id:string;nome:string;criadoEm:string|null;atualizadoEm:string|null;capaUrl?:string};
type Selecao={galeria:string;fotos:string[];finalizada:boolean;comentarios:Record<string,string>;atualizadoEm?:string};

export default function DashboardPage(){
 const router=useRouter(),supabase=useMemo(()=>createClient(),[]);
 const[carregando,setCarregando]=useState(true),[erro,setErro]=useState(""),[email,setEmail]=useState(""),[nome,setNome]=useState("");
 const[galerias,setGalerias]=useState<Galeria[]>([]),[projetosMetricos,setProjetosMetricos]=useState<ProjetoGrafico[]>([]),[projetosRecentes,setProjetosRecentes]=useState<ProjetoRecente[]>([]),[visaoGraficos,setVisaoGraficos]=useState<UnidadeGrafico>("projetos"),[selecoes,setSelecoes]=useState<Record<string,Selecao>>({}),[notifVistoEm,setNotifVistoEm]=useState<string|null>(null),[sinoAberto,setSinoAberto]=useState(false);
 useEffect(()=>{if(!carregando)return;const t=window.setTimeout(()=>{setErro(e=>e||"O carregamento demorou mais que o esperado. Atualize a página ou tente novamente.");setCarregando(false)},8000);return()=>window.clearTimeout(t)},[carregando]);
 useEffect(()=>{let ativo=true;(async()=>{try{const{data:auth,error:authError}=await supabase.auth.getUser();if(authError||!auth.user){router.replace("/login");return}const uid=auth.user.id;setEmail(auth.user.email??"");void inscreverPush(uid);const[perfilRes,galeriasRes,projetosRes]=await Promise.all([supabase.from("perfis").select("nome_estudio,notif_visto_em").eq("id",uid).maybeSingle(),supabase.from("galerias").select("id,titulo,projeto_id,criado_em,link_ate,prova,etapa").eq("user_id",uid).order("criado_em",{ascending:false}),supabase.from("galeria_projetos").select("id,nome,prova,criado_em,atualizado_em,capa_galeria_id,capa_arquivo").eq("user_id",uid).order("atualizado_em",{ascending:false})]);if(!ativo)return;if(galeriasRes.error||projetosRes.error){setErro("Não foi possível carregar seu painel agora.");setCarregando(false);return}setNome((perfilRes.data?.nome_estudio as string|null)?.trim()??"");setNotifVistoEm((perfilRes.data?.notif_visto_em as string|null)??null);const resumoPorId=new Map<string,string>();const mapaUrls=new Map<string,string>();const bases=galeriasRes.data??[],projetosBase=projetosRes.data??[];const capasProjetos=projetosBase.slice(0,2).filter(p=>p.capa_galeria_id&&p.capa_arquivo);
// Capas das galerias passam exclusivamente pelo R2 privado; sem chamadas diretas ao Storage.
const{data:sessao}=await supabase.auth.getSession();
const token=sessao.session?.access_token;
if(token){
 try{
  const response=await fetch("/api/dashboard/covers",{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
  if(!response.ok)throw new Error("Capas indisponíveis");
  const payload=await response.json() as {covers?:Record<string,{name:string;url:string;count:number}>};
  for(const [id,cover] of Object.entries(payload.covers??{})){
   if(!cover?.name||!cover.url)continue;
   resumoPorId.set(id,cover.name);
   mapaUrls.set(`${uid}/${id}/thumbs/${cover.name}`,cover.url);
   mapaUrls.set(`${uid}/${id}/${cover.name}`,cover.url);
  }
 }catch{setErro("Não foi possível carregar algumas capas das galerias.");}
}
const caminhosProjetos=[...new Set(capasProjetos.map(p=>`${uid}/${p.capa_galeria_id}/thumbs/${p.capa_arquivo}`))];
if(caminhosProjetos.length){
 if(token)for(let i=0;i<caminhosProjetos.length;i+=200){
  try{
   const resposta=await fetch("/api/projetos/preview-urls",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},cache:"no-store",body:JSON.stringify({paths:caminhosProjetos.slice(i,i+200)})});
   if(!resposta.ok)throw new Error("Falha na assinatura das capas.");
   const retorno=await resposta.json() as {urls?:Record<string,string>};
   for(const [caminho,url] of Object.entries(retorno.urls??{}))mapaUrls.set(caminho,url);
  }catch{setErro("Não foi possível carregar algumas capas dos projetos.");}
 }
}if(!ativo)return;const lista:Galeria[]=bases.map(g=>{const id=g.id as string,nomeCapa=resumoPorId.get(id)??null,prova=Boolean(g.prova);return{id,titulo:(g.titulo as string)||"Galeria",projetoId:(g.projeto_id as string|null)??null,criadoEm:(g.criado_em as string|null)??null,linkAte:(g.link_ate as string|null)??null,prova,etapa:((g.etapa as Etapa|null)??(prova?"prova":"entrega")),capaUrl:(nomeCapa?(mapaUrls.get(`${uid}/${id}/thumbs/${nomeCapa}`)??mapaUrls.get(`${uid}/${id}/${nomeCapa}`)):undefined)??(()=>{const p=projetosBase.find(p=>p.id===g.projeto_id&&p.capa_galeria_id&&p.capa_arquivo);return p?mapaUrls.get(`${uid}/${p.capa_galeria_id}/thumbs/${p.capa_arquivo}`):undefined})()}});setGalerias(lista);setProjetosMetricos(projetosBase.map(p=>({id:p.id as string,criadoEm:(p.criado_em as string|null)??null,prova:Boolean(p.prova)})));setProjetosRecentes(projetosBase.slice(0,2).map(p=>{const coverPath=p.capa_galeria_id&&p.capa_arquivo?`${uid}/${p.capa_galeria_id}/thumbs/${p.capa_arquivo}`:null;const fallback=lista.find(g=>g.projetoId===p.id&&g.capaUrl)?.capaUrl;return{id:p.id as string,nome:(p.nome as string)||"Projeto",criadoEm:(p.criado_em as string|null)??null,atualizadoEm:(p.atualizado_em as string|null)??null,capaUrl:(coverPath?mapaUrls.get(coverPath):undefined)??fallback}}));const ids=lista.map(g=>g.id),mapa:Record<string,Selecao>={};if(ids.length){const{data,error}=await supabase.from("selecoes").select("galeria,fotos,finalizada,comentarios,atualizado_em").in("galeria",ids);if(!ativo)return;if(error){setErro("Não foi possível carregar as seleções agora.");setCarregando(false);return}for(const s of data??[])mapa[s.galeria as string]={galeria:s.galeria as string,fotos:(s.fotos as string[])??[],finalizada:Boolean(s.finalizada),comentarios:(s.comentarios as Record<string,string>|null)??{},atualizadoEm:(s.atualizado_em as string|null)??undefined}}setSelecoes(mapa);setCarregando(false)}catch{if(ativo){setErro("Não foi possível carregar seu painel agora.");setCarregando(false)}}})();return()=>{ativo=false}},[router,supabase]);
 const pendentes=galerias.filter(g=>g.etapa==="prova"&&!selecoes[g.id]?.finalizada).length;
 const graficos=calcularGraficosDashboard(projetosMetricos,galerias,selecoes,visaoGraficos);
 const nomeUnidade=visaoGraficos==="projetos"?"projeto":"galeria";
 const pluralUnidade=visaoGraficos==="projetos"?"projetos":"galerias";
 const pendentesLista=galerias.filter(g=>g.etapa==="prova"&&!selecoes[g.id]?.finalizada).sort((a,b)=>(selecoes[b.id]?.atualizadoEm??b.criadoEm??"").localeCompare(selecoes[a.id]?.atualizadoEm??a.criadoEm??"")).slice(0,2);
 const notificacoes=galerias.filter(g=>selecoes[g.id]?.finalizada).map(g=>({id:g.id,titulo:g.titulo,quando:selecoes[g.id].atualizadoEm,qtd:selecoes[g.id].fotos.length})).sort((a,b)=>(b.quando??"").localeCompare(a.quando??"")),naoLidas=notificacoes.filter(n=>!notifVistoEm||Boolean(n.quando&&n.quando>notifVistoEm)).length;
 const [horaDoSino,setHoraDoSino]=useState(0);
 function abrirSino(){setHoraDoSino(Date.now());setSinoAberto(v=>!v)}async function marcarNotificacoesComoLidas(){if(!naoLidas)return;const{data:auth}=await supabase.auth.getUser();if(!auth.user){router.replace("/login");return}const iso=new Date().toISOString(),ant=notifVistoEm;setNotifVistoEm(iso);const{error}=await supabase.from("perfis").upsert({id:auth.user.id,notif_visto_em:iso});if(error){setNotifVistoEm(ant);setErro("Não foi possível marcar as notificações como lidas.")}}function abrirNotificacao(){setSinoAberto(false);router.push("/dashboard/projetos")}function relativo(iso?:string){if(!iso)return"Sem atualização";const min=Math.max(0,Math.floor((horaDoSino-new Date(iso).getTime())/60000));if(min<1)return"agora";if(min<60)return`há ${min} min`;const h=Math.floor(min/60);if(h<24)return`há ${h}h`;const d=Math.floor(h/24);if(d<7)return`há ${d} dia${d===1?"":"s"}`;return new Date(iso).toLocaleDateString("pt-BR")}function dataCurta(iso:string|null){return iso?new Date(iso).toLocaleDateString("pt-BR",{day:"2-digit",month:"short"}).replace(".",""):"—"}
  const bellRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!sinoAberto) return;
    function fechar(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSinoAberto(false);
        bellRef.current?.focus();
      }
    }
    document.addEventListener("keydown", fechar);
    return () => document.removeEventListener("keydown", fechar);
  }, [sinoAberto]);
  const indisponivel = erro && !projetosMetricos.length && !galerias.length;
  return (
    <div className="dash mf-shift ft-overview-premium">
      <MenuFotografo />
      <main className="ft-studio">
        <header className="studio-head">
          <div>
            <h1>Sua visão geral</h1>
            <p>{nome || email}</p>
          </div>
          <div className="studio-tools">
            <StorageUsageIndicator />
            <button
              className="bell"
              ref={bellRef}
              type="button"
              aria-label="Atividade recente"
              aria-expanded={sinoAberto}
              onClick={abrirSino}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
              </svg>
              {naoLidas > 0 && <span className="bell-dot">{naoLidas > 9 ? "9+" : naoLidas}</span>}
            </button>
            <button className="dash-btn" onClick={() => router.push("/dashboard/projetos?novo=1")}>
              + Novo projeto
            </button>
            {sinoAberto && (
              <div className="bell-pop" role="region" aria-label="Atividade recente">
                <div className="bell-head">
                  <div>
                    <strong>Atividade recente</strong>
                  </div>
                  <button className="bell-read" disabled={!naoLidas} onClick={marcarNotificacoesComoLidas}>
                    {naoLidas ? "Marcar como lidas" : "Tudo lido"}
                  </button>
                </div>
                {notificacoes.length === 0 ? (
                  <div className="bell-empty">Nenhuma atividade recente.</div>
                ) : (
                  notificacoes.slice(0, 5).map((n) => (
                    <button className="bell-item" key={n.id} onClick={() => abrirNotificacao()}>
                      <div>
                        {(!notifVistoEm || Boolean(n.quando && n.quando > notifVistoEm)) && (
                          <span className="bell-unread" />
                        )}
                        Cliente concluiu a seleção · {n.titulo}
                      </div>
                      <div className="bell-meta">
                        {n.qtd} foto{n.qtd === 1 ? "" : "s"} · {relativo(n.quando)}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </header>
        {erro && (
          <div className="studio-error" role="alert">
            {erro}
            <button onClick={() => window.location.reload()}>Tentar novamente</button>
          </div>
        )}
        <div className="studio-grid" data-unavailable={Boolean(indisponivel)}>
          {carregando ? (
            <div role="status" className="studio-loading">
              Sincronizando dados do painel…
            </div>
          ) : (
            !indisponivel && (
              <section className="daily-section" aria-labelledby="recentes">
                <div className="studio-heading">
                  <h2 id="recentes">Projetos recentes</h2>
                  <button onClick={() => router.push("/dashboard/projetos")}>
                    Ver projetos <span aria-hidden="true">→</span>
                  </button>
                </div>
                {projetosRecentes.length === 0 ? (
                  <p className="studio-empty">Nenhum projeto criado ainda.</p>
                ) : (
                  <div className="studio-projects">
                    {projetosRecentes.map((p) => {
                      const pastas = galerias.filter((g) => g.projetoId === p.id).length;
                      return (
                        <button
                          key={p.id}
                          className="studio-project"
                          onClick={() => router.push(`/dashboard/projetos/${p.id}`)}
                          aria-label={`Abrir projeto ${p.nome}`}
                        >
                          <span className="studio-photo">
                            {p.capaUrl ? <img src={p.capaUrl} alt="" onError={hideBrokenCover} /> : null}
                            <CoverIcon />
                          </span>
                          <strong>{p.nome}</strong>
                          <span>
                            {pastas} {pastas === 1 ? "galeria" : "galerias"} · Atualizado em{" "}
                            {dataCurta(p.atualizadoEm ?? p.criadoEm)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )
          )}
          <aside className="studio-side" aria-label="Rotina do estúdio">
            <DashboardActionCenter />
            {!carregando && !indisponivel && (
              <section className="studio-waiting">
                <div className="studio-heading">
                  <h2>Seleções aguardando cliente</h2>
                  <span>{pendentes}</span>
                </div>
                {pendentesLista.length === 0 ? (
                  <p>Nenhuma seleção aguardando cliente.</p>
                ) : (
                  pendentesLista.map((g) => {
                    const dias = diasAteDataCalendario(g.linkAte);
                    const s = selecoes[g.id],
                      comentarios = Object.values(s?.comentarios ?? {}).filter((x) => x?.trim()).length;
                    return (
                      <div className="studio-proof" key={g.id}>
                        <div className="list-cover">
                          {g.capaUrl ? <img src={g.capaUrl} alt="" onError={hideBrokenCover} /> : null}
                          <CoverIcon />
                        </div>
                        <div>
                          <strong>{g.titulo}</strong>
                          <p>
                            {s
                              ? `${s.fotos.length} escolhida${s.fotos.length === 1 ? "" : "s"} · ${comentarios} comentário${comentarios === 1 ? "" : "s"}`
                              : "Aguardando primeira interação do cliente"}
                          </p>
                          {dias !== null && dias >= 0 && dias <= 7 && (
                            <p>
                              {dias === 0
                                ? "Link vence hoje"
                                : `Link vence em ${dias} dia${dias === 1 ? "" : "s"}`}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <button onClick={() => router.push("/dashboard/projetos")}>
                  Ver projetos <span aria-hidden="true">→</span>
                </button>
              </section>
            )}
          </aside>
          {!carregando && !indisponivel && (
            <section className="overview-section" aria-labelledby="panorama">
              <div className="studio-heading">
                <h2 id="panorama">Panorama do estúdio</h2>
                <div
                  className="studio-switch"
                  role="group"
                  aria-label="Visualizar estatísticas de projetos ou galerias"
                >
                  <button
                    aria-pressed={visaoGraficos === "projetos"}
                    onClick={() => setVisaoGraficos("projetos")}
                  >
                    Projetos
                  </button>
                  <button
                    aria-pressed={visaoGraficos === "pastas"}
                    onClick={() => setVisaoGraficos("pastas")}
                  >
                    Galerias
                  </button>
                </div>
              </div>
              {graficos.total === 0 ? (
                <p className="studio-empty">
                  {visaoGraficos === "projetos"
                    ? "A evolução mensal e as etapas aparecerão aqui após o primeiro projeto."
                    : "Nenhuma galeria criada ainda."}
                </p>
              ) : (
                <div className="studio-report" aria-live="polite">
                  <div>
                    <h3>Últimos 6 meses</h3>
                    <div className="studio-bars">
                      {graficos.meses.map((mes) => (
                        <div
                          key={mes.label}
                          role="img"
                          aria-label={`${mes.label}: ${mes.qtd} ${mes.qtd === 1 ? nomeUnidade : pluralUnidade}`}
                        >
                          <div style={{ height: `${(mes.qtd / graficos.maximoMes) * 100}%` }}>
                            <b>{mes.qtd}</b>
                          </div>
                          <span>{mes.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3>{visaoGraficos === "projetos" ? "Etapas dos projetos" : "Etapas das galerias"}</h3>
                    <div className="studio-breakdown">
                      <div className="studio-ring" style={{ background: graficos.gradiente }}>
                        <div>
                          <strong>{graficos.total}</strong>
                          {graficos.total === 1 ? nomeUnidade : pluralUnidade}
                        </div>
                      </div>
                      <ul>
                        {graficos.categorias.map((item) => (
                          <li key={item.chave}>
                            <i style={{ background: item.cor }} />
                            {item.nome}
                            <b>{item.qtd}</b>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

function hideBrokenCover(event: React.SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.hidden = true;
}
function CoverIcon() {
  return (
    <svg
      aria-hidden="true"
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="m4 18 5-4 3 2 4-5 5 6" />
    </svg>
  );
}
