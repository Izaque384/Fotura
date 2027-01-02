"use client";
import { emptyGalleryMessage } from "../../../lib/gallery-guidance";
import { isDelivered, isProof } from "../../../lib/delivery-state";
import { notify } from "../../components/PanelKit";
import { GalleryAccess } from "../../components/GalleryAccess";
import { ActionFeedback } from "../../components/PanelKit";
import { pixOrderReference } from "../../../lib/pix-display";
import GalleryCredit from "../../components/GalleryCredit";

import PublicProjectLoadingScreen from "../../components/PublicProjectLoadingScreen";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { isGalleryUuid } from "../../../lib/gallery-links";
import { dataCalendarioExpirada } from "../../../lib/date-only";

import { registrarEventoProduto } from "../../../lib/product-analytics";
import PublicProjectHero, { publicCoverFont } from "../../components/PublicProjectHero";
import { ArrowDownIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, ExternalLinkIcon, MoreIcon } from "../../components/FoturaIcons";
import { Heart, PhotoSelection, PhotoStrip, numberOf } from "./PhotoSelection";
import ui from "./viewer.module.css";
import {Compare,CompareIcon} from "./GalleryTools";
import FirstAccessTour from "./FirstAccessTour";
import SelectionGuide from "./SelectionGuide";
import GalleryZipDialog, { type GalleryZipPlan } from "./GalleryZipDialog";
import { PixDialog } from "./PixDialog";
import { loadGalleryGrid, clearCachedGalleryGrid } from "./gallery-image-cache";

import type { Foto, Perfil, Selecao, Meta, ProjectClientContext, GallerySignedPayload } from "./gallery-types";

export type { ProjectClientContext } from "./gallery-types";
type GaleriaClienteViewProps={sample?:{photos:Foto[];meta:Meta};routeRefOverride?:string;projectContext?:ProjectClientContext};
function urlPreviewGaleria(galeria:string,nome:string,modo:"grade"|"lightbox"){
 return "/api/fotos/preview?galeria="+encodeURIComponent(galeria)+"&arquivo="+encodeURIComponent(nome)+"&modo="+modo;
}
function fonteGrade(foto:Foto,galeria:string,mobile:boolean,index:number){
 const direta=foto.thumb||foto.url;
 if(mobile&&index>=4&&(foto.thumbBytes??0)>300*1024&&direta&&!direta.startsWith("/api/"))return urlPreviewGaleria(galeria,foto.nome,"grade")+"&v=3";
 return direta||urlPreviewGaleria(galeria,foto.nome,"grade");
}

function DownloadIcon({size=18}:{size?:number}){return <svg className="gc-download-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/></svg>}
// O quadro é dimensionado pelo formato da miniatura já visível, não pelo arquivo original.
function razaoFoto(foto:Foto|undefined, imagem?:HTMLImageElement):number {
  const largura=imagem?.naturalWidth||foto?.largura||3;
  const altura=imagem?.naturalHeight||foto?.altura||2;
  return Math.max(.2,Math.min(6,largura/Math.max(1,altura)));
}
function calcularQuadroFoto(razao:number):{width:number;height:number}{
  const larguraDisponivel=window.innerWidth;
  const alturaViewport=Math.min(window.innerHeight,window.visualViewport?.height||window.innerHeight);
  const alturaDisponivel=Math.max(90,alturaViewport);
  const width=Math.min(larguraDisponivel,alturaDisponivel*razao);
  return {width:Math.round(width),height:Math.round(width/razao)};
}

export function GaleriaClienteView({routeRefOverride,projectContext,sample}:GaleriaClienteViewProps={}){
 const[quadroLightbox,setQuadroLightbox]=useState<{width:number;height:number}|null>(null);
 const[qualidadeMobile,setQualidadeMobile]=useState(false);
 const[lightboxFallback,setLightboxFallback]=useState<string|null>(null);
 const[lightboxRetry,setLightboxRetry]=useState(0);
 const[originalSolicitado,setOriginalSolicitado]=useState<string|null>(null);
 const[lightboxReady,setLightboxReady]=useState<{key:string;url:string}|null>(null);
 const[thumbLightbox,setThumbLightbox]=useState<{nome:string;url:string;width:number;height:number}|null>(null);
 const[zoomFoto,setZoomFoto]=useState({scale:1,x:0,y:0});
 const[downloadFotoStatus,setDownloadFotoStatus]=useState<{nome:string;fase:"baixando"|"iniciado"|"erro"}|null>(null);
 const downloadFotoBusy=useRef(false),downloadFeedbackTimer=useRef<number|null>(null),ignorarCliqueAte=useRef(0);
 const zoomAtual=useRef({scale:1,x:0,y:0});
 const toqueFoto=useRef<{mode:"swipe"|"pan"|"pinch";x:number;y:number;initialX:number;initialY:number;distancia?:number;escala?:number}|null>(null);
 const ultimoToque=useRef<{x:number;y:number;quando:number}|null>(null);
 useEffect(()=>()=>{if(downloadFeedbackTimer.current!==null)window.clearTimeout(downloadFeedbackTimer.current)},[]);
 const razaoLightbox=useRef(3/2);
 const params=useParams();const routeRef=routeRefOverride||(params.slug as string);const[slug,setSlug]=useState(()=>routeRefOverride||(isGalleryUuid(routeRef)?routeRef:""));const[carregando,setCarregando]=useState(!sample),[naoAchou,setNaoAchou]=useState(false),[mensagem,setMensagem]=useState("");const[colunasGaleria,setColunasGaleria]=useState(4),[limiteVisiveis,setLimiteVisiveis]=useState(40);const[meta,setMeta]=useState<Meta|null>(sample?.meta??null),[perfil,setPerfil]=useState<Perfil>({nome:sample?projectContext?.studioName??null:null,logo:null,cor:null}),[fotos,setFotos]=useState<Foto[]>(sample?.photos??[]),[falhaFotos,setFalhaFotos]=useState(false),[fotosProntas,setFotosProntas]=useState<Record<string,boolean>>({}),[capaUrl,setCapaUrl]=useState<string|null>(null),[capaPreservada,setCapaPreservada]=useState(false),[capaPreviewUrl,setCapaPreviewUrl]=useState<string|null>(null),[heroPronto,setHeroPronto]=useState(false);const[selecionadas,setSelecionadas]=useState<string[]>([]),[finalizada,setFinalizada]=useState(false),[comentarios,setComentarios]=useState<Record<string,string>>({}),[aberta,setAberta]=useState<number|null>(null),[lightboxUrl,setLightboxUrl]=useState<string|null>(null),[lightboxNome,setLightboxNome]=useState<string|null>(null),[lightboxCarregando,setLightboxCarregando]=useState(false),[lightboxErro,setLightboxErro]=useState(false),[rascunho,setRascunho]=useState(""),[protegendoCaptura,setProtegendoCaptura]=useState(false);const[senha,setSenha]=useState(""),[senhaErro,setSenhaErro]=useState(""),[validando,setValidando]=useState(false),[limiteMsg,setLimiteMsg]=useState(""),[baixandoTudo,setBaixandoTudo]=useState(false),[zipPlan,setZipPlan]=useState<GalleryZipPlan|null>(null),[zipOpen,setZipOpen]=useState(false),[zipError,setZipError]=useState(""),[zipRequested,setZipRequested]=useState(false),[confirmandoFinalizacao,setConfirmandoFinalizacao]=useState(false),[finalizando,setFinalizando]=useState(false),[processandoCompra,setProcessandoCompra]=useState(false),[assistenteAberto,setAssistenteAberto]=useState(false),[tutorialEtapa,setTutorialEtapa]=useState<1|2>(1),[guiaSelecaoAberto,setGuiaSelecaoAberto]=useState(false),[guiaSelecaoEtapa,setGuiaSelecaoEtapa]=useState<1|2>(1),[pinModal,setPinModal]=useState(false),[pinDownload,setPinDownload]=useState(""),[pinErro,setPinErro]=useState(""),[pinValidando,setPinValidando]=useState(false),[downloadPendente,setDownloadPendente]=useState<{tipo:"individual"|"todos";nome?:string}|null>(null);const downloadAbort=useRef<AbortController|null>(null),ultimaAssinatura=useRef(0),renovacaoEmAndamento=useRef<Promise<Foto[]|null>|null>(null),estadoEmAndamento=useRef<Promise<void>|null>(null),filaSalvamento=useRef<Promise<void>>(Promise.resolve()),selecaoAtual=useRef<string[]>([]),comentariosAtuais=useRef<Record<string,string>>({}),salvamentoPendente=useRef<{fotos:string[];comentarios:Record<string,string>}|null>(null),imagensFalharam=useRef<Set<string>>(new Set()),lightboxHistorico=useRef(false),menuMais=useRef<HTMLDetailsElement|null>(null),seletorGaleria=useRef<HTMLLabelElement|null>(null),botaoBaixarTodas=useRef<HTMLButtonElement|null>(null),primeiraBolinhaSelecao=useRef<HTMLButtonElement|null>(null),primeiraImagemSelecao=useRef<HTMLImageElement|null>(null),originaisCache=useRef<Map<string,string>>(new Map()),originaisPendentes=useRef<Map<string,Promise<string|null>>>(new Map()),originaisAquecidos=useRef<Map<string,{imagem:HTMLImageElement;promessa:Promise<string|null>}>>(new Map()),aquecimentosAtivos=useRef(0),hoverOriginalTimer=useRef<number|null>(null),sentinelaFotos=useRef<HTMLDivElement|null>(null);
 async function carregar(forcar=false){setCarregando(true);setMensagem("");setFalhaFotos(false);setFotosProntas({});const fotosIniciais=loadGalleryGrid(slug,forcar).catch(()=>null);const r=await fetch(`/api/galeria/publica?galeria=${encodeURIComponent(slug)}`,{cache:"no-store"});if(r.status===404){setNaoAchou(true);setCarregando(false);return}if(!r.ok){setMensagem("Não foi possível carregar a galeria.");setCarregando(false);return}const d=await r.json() as {galeria:Meta;perfil:Perfil;selecao:Selecao|null};setMeta(d.galeria);setPerfil(d.perfil);if(d.galeria.assistenteAtivo&&projectContext&&!projectContext.singleGallery&&(!d.galeria.prova||d.galeria.etapa==="entrega")){try{const k=`fotura_tour_${projectContext.id}`;if(!localStorage.getItem(k)){setTutorialEtapa(1);setAssistenteAberto(true);registrarEventoProduto("gallery_assist_opened",{rota:window.location.pathname,entidade:"projeto",entidadeId:projectContext.id,detalhes:{tutorial:"galeria_e_download"}})}}catch{}}registrarEventoProduto("public_gallery_view",{rota:window.location.pathname,entidade:"galeria",entidadeId:d.galeria.publicRef??slug,detalhes:{modo:d.galeria.prova?"prova":"entrega"}});if(!projectContext&&d.galeria.publicRef&&window.location.pathname!==`/g/${d.galeria.publicRef}`)window.history.replaceState(window.history.state,"",`/g/${d.galeria.publicRef}${window.location.search}`);if(d.selecao){selecaoAtual.current=d.selecao.fotos;comentariosAtuais.current=d.selecao.comentarios;setSelecionadas(d.selecao.fotos);setFinalizada(d.selecao.finalizada);setComentarios(d.selecao.comentarios)}else{selecaoAtual.current=[];comentariosAtuais.current={};setSelecionadas([]);setFinalizada(false);setComentarios({})}if(!d.galeria.linkExpirado&&d.galeria.desbloqueada){const resposta=await fotosIniciais;const df=await renovarAssinaturas(resposta?.ok&&(resposta.payload?.revisaoSequencia!==d.galeria.revisaoSequencia||Boolean(resposta.payload?.watermarkProtected)!==Boolean(d.galeria.watermarkAtivo)||(resposta.payload?.etapa&&resposta.payload.etapa!==d.galeria.etapa)||(resposta.payload?.entregaPublicadaEm!==undefined&&resposta.payload.entregaPublicadaEm!==d.galeria.entregaPublicadaEm))?loadGalleryGrid(slug,true).catch(()=>null):Promise.resolve(resposta),d.galeria.capa);if(!df)setFalhaFotos(true)}else{setFotos([]);setCapaUrl(null);setCapaPreviewUrl(null)}setCarregando(false)}
 async function renovarAssinaturas(respostaInicial?:Promise<{status:number;ok:boolean;payload:GallerySignedPayload|null}|null>,capaNomePreferida?:string|null,forcar=false){if(renovacaoEmAndamento.current)return renovacaoEmAndamento.current;const tarefa=(async()=>{const rf=await (respostaInicial??loadGalleryGrid(slug,forcar).catch(()=>null));if(!rf)return null;if(rf.status===401){clearCachedGalleryGrid(slug);setMeta(m=>m?{...m,desbloqueada:false}:m);setFotos([]);setCapaUrl(null);setMensagem("Sua sessão de acesso expirou. Digite a senha novamente.");return null}if(rf.status===403){clearCachedGalleryGrid(slug);setMeta(m=>m?{...m,linkExpirado:true}:m);setFotos([]);setCapaUrl(null);return null}if(rf.status===404){clearCachedGalleryGrid(slug);setNaoAchou(true);setFotos([]);setCapaUrl(null);return null}if(!rf.ok||!rf.payload)return null;const df=rf.payload;const dimensoesAtuais=new Map(fotos.filter(f=>f.largura&&f.altura).map(f=>[f.nome,{largura:f.largura,altura:f.altura}]));const base=df.fotos.map(f=>{const d=dimensoesAtuais.get(f.nome);return d&&!f.largura?{...f,...d}:f});setFotos(base);setFalhaFotos(false);setCapaUrl(df.capaUrl);setCapaPreservada(Boolean(df.capaPreservada));const capaNome=capaNomePreferida??meta?.capa;const preview=(capaNome?base.find(f=>f.nome===capaNome)?.thumb:null)??base[0]?.thumb??null;setCapaPreviewUrl(df.capaPreservada?null:preview);ultimaAssinatura.current=Date.now();imagensFalharam.current.clear();originaisCache.current.clear();originaisPendentes.current.clear();originaisAquecidos.current.clear();for(const foto of base)if(foto.url&&foto.thumb&&foto.url!==foto.thumb)originaisCache.current.set(foto.nome,foto.url);return base})();renovacaoEmAndamento.current=tarefa;try{return await tarefa}finally{renovacaoEmAndamento.current=null}}
 async function revalidarEstado(){if(sample)return;if(estadoEmAndamento.current)return estadoEmAndamento.current;const tarefa=(async()=>{try{const r=await fetch(`/api/galeria/publica?galeria=${encodeURIComponent(slug)}`,{cache:"no-store"});if(r.status===404){setNaoAchou(true);setFotos([]);setCapaUrl(null);return}if(!r.ok)return;const d=await r.json() as {galeria:Meta;perfil:Perfil;selecao:Selecao|null};setMeta(d.galeria);setPerfil(d.perfil);if(d.galeria.linkExpirado){setFotos([]);setCapaUrl(null);return}if(d.galeria.temSenha&&!d.galeria.desbloqueada){clearCachedGalleryGrid(slug);setAberta(null);setCompare(false);setZipOpen(false);originaisCache.current.clear();setFotos([]);setCapaUrl(null);setMensagem("Sua sessão de acesso expirou. Digite a senha novamente.");return}if(meta&&(meta.revisaoSequencia!==d.galeria.revisaoSequencia||meta.etapa!==d.galeria.etapa||meta.entregaPublicadaEm!==d.galeria.entregaPublicadaEm)){
   setAberta(null);setCompare(false);setEscolhidas(false);clearCachedGalleryGrid(slug);
   setFotos([]);setFotosProntas({});setCarregando(true);
   try {
     await renovacaoEmAndamento.current;
     const refreshed=await renovarAssinaturas(undefined,d.galeria.capa,true);
     if(!refreshed)setFalhaFotos(true);
   } finally {setCarregando(false)}
 }
 // Only hydrate editable data on the transition back from a locked selection.
 // Routine refreshes must not overwrite local edits.
 if(d.selecao && (d.selecao.finalizada || (finalizada && isProof(d.galeria) && d.galeria.etapa==="prova"))){
   selecaoAtual.current=d.selecao.fotos;comentariosAtuais.current=d.selecao.comentarios;setSelecionadas(d.selecao.fotos);setComentarios(d.selecao.comentarios);setFinalizada(d.selecao.finalizada);salvamentoPendente.current=null}}catch{}})();estadoEmAndamento.current=tarefa;try{await tarefa}finally{estadoEmAndamento.current=null}}
 async function repetirSalvamentoPendente(){const p=salvamentoPendente.current;if(!p||finalizada)return;await salvar(selecaoAtual.current,false,comentariosAtuais.current)}
 useEffect(()=>{setHeroPronto(false);if(!capaUrl)return;if(capaUrl.startsWith("data:image")){setHeroPronto(true);return}let ativo=true;const img=new Image();img.fetchPriority="high";img.decoding="async";const concluir=async()=>{try{await img.decode()}catch{}if(ativo)setHeroPronto(true)};img.onload=()=>{void concluir()};img.onerror=()=>{if(ativo)setHeroPronto(true)};img.src=capaUrl;if(img.complete)void concluir();return()=>{ativo=false;img.onload=null;img.onerror=null}},[capaUrl]);useEffect(()=>{if(projectContext){setSlug(routeRef);setNaoAchou(false);return}let ativo=true;if(isGalleryUuid(routeRef))setSlug(routeRef);else setCarregando(true);void fetch(`/api/galeria/resolve?ref=${encodeURIComponent(routeRef)}`,{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error();const d=await r.json() as {id:string;ref:string;projectRef?:string|null};if(!ativo)return;if(d.projectRef){const q=new URLSearchParams(window.location.search);q.set("pasta",d.id);window.location.replace(`/p/${encodeURIComponent(d.projectRef)}?${q.toString()}`);return}setSlug(d.id)}).catch(()=>{if(ativo&&!isGalleryUuid(routeRef)){setNaoAchou(true);setCarregando(false)}});return()=>{ativo=false}},[routeRef,projectContext]);useEffect(()=>{if(slug&&!sample)carregar()},[slug]);
 const pix=meta?.pix;
 const pixLocked=pix?.status==="aguardando_pix"||pix?.status==="pendente";
 useEffect(()=>{
   if(!pixLocked && !(finalizada && meta && isProof(meta) && meta.desbloqueada && !meta.linkExpirado))return;
   const timer=setInterval(()=>{if(!document.hidden)void revalidarEstado()},15000);
   return ()=>clearInterval(timer);
 },[slug,pixLocked,pix?.id,pix?.status,finalizada,meta?.etapa,meta?.prova,meta?.desbloqueada,meta?.linkExpirado,meta?.entregaPublicadaEm]);
 async function pixAction(acao:"informar"|"cancelar"){
   const r=await fetch("/api/vendas/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({galeria:slug,acao,pedido:pix?.id})});
   if(!r.ok)throw Error();
   const d=await r.json();
   setMeta(m=>m?{...m,pix:d.pix}:m);
 }
 const [compare,setCompare]=useState(false);
 const [comentando,setComentando]=useState(false);
 const [escolhidas,setEscolhidas]=useState(false);
 const fotoLightbox=aberta===null?undefined:fotos[aberta];
 const originalPermitido=Boolean(meta?.downloadAtivo&&!meta?.downloadPinNecessario&&!meta?.watermarkAtivo&&(!meta.prova||isDelivered(meta)));
 const photoKey=JSON.stringify([slug,fotoLightbox?.nome,meta?.etapa,meta?.entregaPublicadaEm,meta?.watermarkAtivo,meta?.watermarkTexto,meta?.watermarkOpacidade,originalPermitido,meta?.desbloqueada,meta?.linkExpirado]);
 // Promover a resolução uma única vez por foto aberta. Reduzir o zoom
 // modifica somente a transformação CSS, sem voltar ao endpoint de preview.
 const previewPreferida=!originalPermitido||(qualidadeMobile&&Math.max(fotoLightbox?.largura??0,fotoLightbox?.altura??0)>2600&&originalSolicitado!==photoKey);
 const thumbSuficiente=originalPermitido&&previewPreferida&&qualidadeMobile&&originalSolicitado!==photoKey&&lightboxRetry===0&&thumbLightbox!==null&&thumbLightbox.nome===fotoLightbox?.nome&&Boolean(quadroLightbox)&&
   thumbLightbox.width>=(quadroLightbox?.width??0)*Math.min(3,typeof window==="undefined"?1:window.devicePixelRatio||1)&&
   thumbLightbox.height>=(quadroLightbox?.height??0)*Math.min(3,typeof window==="undefined"?1:window.devicePixelRatio||1);
 const thumbDisplay=thumbSuficiente?thumbLightbox?.url:null;
 const sourceKey=photoKey+":"+previewPreferida;
 const usarPreview=!originalPermitido||(previewPreferida!==(lightboxFallback===sourceKey));
 const requestKey=sourceKey+":"+usarPreview+":"+lightboxRetry+":"+(thumbDisplay??"");
 const readyUrl=lightboxReady?.key===photoKey?lightboxReady.url:null;
 const candidateUrl=lightboxNome===requestKey?lightboxUrl:null;
 const lightboxSources=[...new Set([readyUrl,candidateUrl].filter((url):url is string=>Boolean(url)))];
 function falhaLightbox(){
   setLightboxUrl(null);
   if(originalPermitido&&!usarPreview&&lightboxFallback!==sourceKey){setLightboxFallback(sourceKey);setLightboxCarregando(true);return}
   setLightboxErro(true);setLightboxCarregando(false);
 }
 useEffect(()=>{
    if(aberta===null){setLightboxUrl(null);setLightboxNome(null);setLightboxReady(null);setOriginalSolicitado(null);setLightboxCarregando(false);setLightboxErro(false);return}
    const foto=fotos[aberta];if(!foto)return;
    let cancelado=false;
    setLightboxErro(false);setLightboxNome(null);setLightboxUrl(null);setLightboxCarregando(true);
    if(thumbDisplay&&lightboxFallback!==sourceKey){setLightboxUrl(thumbDisplay);setLightboxNome(requestKey);return}
    if(usarPreview){
      setLightboxUrl(sample?foto.thumb:urlPreviewGaleria(slug,foto.nome,"lightbox")+"&v=3");setLightboxNome(requestKey);
      return;
    }
    const jaCarregado=originaisAquecidos.current.get(foto.nome)?.imagem;
    if(jaCarregado?.complete&&jaCarregado.naturalWidth>0){
      setLightboxNome(requestKey);setLightboxUrl(jaCarregado.src);setLightboxReady({key:photoKey,url:jaCarregado.src});setLightboxCarregando(false);return;
    }
    void (async()=>{
      try{
        const aquecido=originaisAquecidos.current.get(foto.nome);
        if(aquecido){
          aquecido.imagem.fetchPriority="high";const url=await aquecido.promessa;
          if(cancelado)return;
          if(url){setLightboxNome(requestKey);setLightboxUrl(url);setLightboxReady({key:photoKey,url});setLightboxCarregando(false);return}
        }
        const url=await obterOriginal(foto.nome,lightboxRetry>0);
        if(cancelado)return;
        if(!url){falhaLightbox();return}
        setLightboxNome(requestKey);setLightboxUrl(url);
      }catch{if(!cancelado)falhaLightbox()}
    })();
    return()=>{cancelado=true};
  },[aberta,slug,fotoLightbox?.nome,requestKey]);useEffect(()=>{
  if(aberta===null)return;
  const atualizar=()=>setQuadroLightbox(calcularQuadroFoto(razaoLightbox.current));
  window.addEventListener("resize",atualizar);
  window.visualViewport?.addEventListener("resize",atualizar);
  return()=>{window.removeEventListener("resize",atualizar);window.visualViewport?.removeEventListener("resize",atualizar)};
},[aberta]);useEffect(()=>{const pop=()=>{if(!lightboxHistorico.current)return;lightboxHistorico.current=false;setCompare(false);setAberta(null)};window.addEventListener("popstate",pop);return()=>window.removeEventListener("popstate",pop)},[]);useEffect(()=>{if(aberta===null||compare)return;const key=(e:KeyboardEvent)=>{const a=e.target as HTMLElement|null;if(a&&(a.tagName==="TEXTAREA"||a.tagName==="INPUT"))return;if(e.key==="Escape")fecharLightbox();if(e.key==="ArrowRight")proxima();if(e.key==="ArrowLeft")anterior()};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)},[aberta,fotos.length,escolhidas,selecionadas,compare]);useEffect(()=>{if(sample||!meta||meta.linkExpirado||!meta.desbloqueada||!fotos.length)return;const id=window.setInterval(()=>{void renovarAssinaturas()},50*60*1000);return()=>window.clearInterval(id)},[slug,meta?.linkExpirado,meta?.desbloqueada,fotos.length]);useEffect(()=>{if(!meta)return;const id=window.setInterval(()=>{void revalidarEstado()},5*60*1000);return()=>window.clearInterval(id)},[slug,Boolean(meta),finalizada,meta?.revisaoSequencia,meta?.etapa,meta?.entregaPublicadaEm]);useEffect(()=>{if(sample||!meta)return;const atualizar=()=>{void revalidarEstado();if(!meta.linkExpirado&&meta.desbloqueada&&fotos.length&&Date.now()-ultimaAssinatura.current>=45*60*1000)void renovarAssinaturas()};const vis=()=>{if(document.visibilityState==="visible")atualizar()};const online=()=>{atualizar();void repetirSalvamentoPendente()};document.addEventListener("visibilitychange",vis);window.addEventListener("online",online);return()=>{document.removeEventListener("visibilitychange",vis);window.removeEventListener("online",online)}},[slug,meta?.linkExpirado,meta?.desbloqueada,fotos.length,finalizada,meta?.revisaoSequencia,meta?.etapa,meta?.entregaPublicadaEm]);
 useEffect(()=>{if(!meta?.prova||isDelivered(meta))return;const bloquear=(e:Event)=>e.preventDefault();const tecla=(e:KeyboardEvent)=>{if(e.key==="PrintScreen"){setProtegendoCaptura(true);navigator.clipboard?.writeText("").catch(()=>{});window.setTimeout(()=>setProtegendoCaptura(false),1400)}};document.addEventListener("contextmenu",bloquear);document.addEventListener("dragstart",bloquear);window.addEventListener("keydown",tecla);return()=>{document.removeEventListener("contextmenu",bloquear);document.removeEventListener("dragstart",bloquear);window.removeEventListener("keydown",tecla)}},[meta?.prova,meta?.etapa,meta?.entregaPublicadaEm]);useEffect(()=>{const fecharFora=(e:PointerEvent)=>{const menu=menuMais.current;if(menu?.open&&!menu.contains(e.target as Node))menu.removeAttribute("open")};const tecla=(e:KeyboardEvent)=>{if(e.key==="Escape")menuMais.current?.removeAttribute("open")};document.addEventListener("pointerdown",fecharFora);window.addEventListener("keydown",tecla);return()=>{document.removeEventListener("pointerdown",fecharFora);window.removeEventListener("keydown",tecla)}},[]);
 useEffect(()=>{const atualizar=()=>{const mobile=window.innerWidth<=820;setColunasGaleria(mobile?2:4);setQualidadeMobile(mobile)};atualizar();window.addEventListener("resize",atualizar,{passive:true});return()=>window.removeEventListener("resize",atualizar)},[]);
 useEffect(()=>{setLimiteVisiveis(40)},[slug]);
 useEffect(()=>{
  if(carregando||limiteVisiveis>=fotos.length)return;
  const node=sentinelaFotos.current;
  if(!node)return;
  if(typeof IntersectionObserver==="undefined"){setLimiteVisiveis(fotos.length);return}
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting))setLimiteVisiveis(atual=>Math.min(fotos.length,atual+40));
  },{rootMargin:"850px 0px"});
  observer.observe(node);
  return()=>observer.disconnect();
 },[carregando,limiteVisiveis,fotos.length,slug]);
 function fecharGuiaSelecao(){setGuiaSelecaoAberto(false);try{localStorage.setItem("fotura_selection_tour_"+(meta?.publicRef||slug),"1")}catch{}}
 function avancarGuiaSelecao(){if(guiaSelecaoEtapa===1){setGuiaSelecaoEtapa(2);return}fecharGuiaSelecao()}
 useEffect(()=>{
  if(carregando||!meta?.prova||isDelivered(meta)||!meta.assistenteAtivo||!meta.desbloqueada||meta.linkExpirado||finalizada||!fotos.length||assistenteAberto||guiaSelecaoAberto)return;
  try{if(localStorage.getItem("fotura_selection_tour_"+(meta.publicRef||slug))==="1")return}catch{return}
  setGuiaSelecaoEtapa(1);setGuiaSelecaoAberto(true);
 },[carregando,meta?.prova,meta?.etapa,meta?.entregaPublicadaEm,meta?.assistenteAtivo,meta?.desbloqueada,meta?.linkExpirado,meta?.publicRef,finalizada,fotos.length,assistenteAberto,guiaSelecaoAberto,slug]);
 useEffect(()=>{if(finalizada||!meta?.prova||isDelivered(meta))setGuiaSelecaoAberto(false)},[finalizada,meta?.prova,meta?.etapa,meta?.entregaPublicadaEm]);
 function chaveTutorial(){return projectContext?`fotura_tour_${projectContext.id}`:`fotura_tour_${meta?.publicRef??slug}`}function concluirTutorial(){setAssistenteAberto(false);menuMais.current?.removeAttribute("open");try{localStorage.setItem(chaveTutorial(),"1")}catch{}}function avancarTutorial(){const temDownload=Boolean(meta?.downloadAtivo&&meta.downloadCompleto&&(!isProof(meta)));if(tutorialEtapa===1&&temDownload){setTutorialEtapa(2);return}concluirTutorial()}
 async function verificarSenha(){if(validando||!senha)return;setValidando(true);setSenhaErro("");const r=await fetch("/api/galeria/acesso",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({galeria:slug,senha})});setValidando(false);if(r.ok){setSenha("");await carregar(true)}else{const d=await r.json().catch(()=>({error:"Senha incorreta."}));setSenhaErro(r.status===429?d.error:"Senha incorreta. Tente novamente.")}}
 async function obterOriginal(nome:string,forcar=false){if(!forcar){const cache=originaisCache.current.get(nome);if(cache)return cache;const pendente=originaisPendentes.current.get(nome);if(pendente)return pendente}const tarefa=(async()=>{const r=await fetch(`/api/fotos/signed?galeria=${encodeURIComponent(slug)}&arquivo=${encodeURIComponent(nome)}`,{cache:"no-store"});if(!r.ok)return null;const d=await r.json() as {url?:string};if(!d.url)return null;originaisCache.current.set(nome,d.url);return d.url})();if(!forcar)originaisPendentes.current.set(nome,tarefa);try{return await tarefa}finally{if(originaisPendentes.current.get(nome)===tarefa)originaisPendentes.current.delete(nome)}}
 // Cache pequeno de originais já decodificados. A grade nunca recebe arquivos completos.
 // Pré-carrega somente quando há permissão de entrega, sem liberar provas ou PIN.
 function podeAquecerOriginais(){
   return originalPermitido;
 }
 function conexaoParaPreload(){
   const rede=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
   return !rede?.saveData && !["slow-2g","2g","3g"].includes(rede?.effectiveType??"");
 }
 function prepararOriginal(nome:string,prioridade:"low"|"high"="low"):Promise<string|null>{
   if(!podeAquecerOriginais())return Promise.resolve(null);
   const cache=originaisAquecidos.current;
   const existente=cache.get(nome);
   if(existente){
     if(prioridade==="high")existente.imagem.fetchPriority="high";
     // LRU: conserva a imagem que a pessoa vai abrir e a seguinte.
     cache.delete(nome);cache.set(nome,existente);
     return existente.promessa;
   }
   // Evita iniciar dezenas de downloads ao percorrer uma grade com o cursor.
   if(aquecimentosAtivos.current>=2)return Promise.resolve(null);
   aquecimentosAtivos.current++;
   const imagem=new Image();
   imagem.decoding="async";
   imagem.fetchPriority=prioridade;
   const promessa=(async()=>{
     const url=await obterOriginal(nome);
     if(!url)return null;
     imagem.src=url;
     try{await imagem.decode()}catch{
       if(!imagem.complete||!imagem.naturalWidth)return null;
     }
     return url;
   })().catch(()=>null).finally(()=>{aquecimentosAtivos.current=Math.max(0,aquecimentosAtivos.current-1)});
   cache.set(nome,{imagem,promessa});
   // No máximo três originais decodificados em memória por galeria aberta.
   while(cache.size>3){
     const primeiro=cache.keys().next().value;
     if(primeiro===undefined)break;
     cache.delete(primeiro);
   }
   void promessa.then(url=>{
     if(!url&&cache.get(nome)?.promessa===promessa)cache.delete(nome);
   });
   return promessa;
 }
 useEffect(()=>{
   // Para galerias pequenas, obter assinaturas em lote elimina uma ida à API
   // a cada clique. Apenas guarda URLs: não transfere imagens originais.
   // Galerias com PIN, provas e arquivos sem permissão não entram nesse fluxo.
   if(carregando||!slug||!meta||!podeAquecerOriginais()||!conexaoParaPreload()||
      fotos.length<2||fotos.length>12)return;
   let cancelado=false;
   const timer=window.setTimeout(()=>{
     void fetch(`/api/fotos/signed?galeria=${encodeURIComponent(slug)}&modo=originais`,{cache:"no-store"})
       .then(async resposta=>resposta.ok?await resposta.json() as {modo?:string;fotos?:Foto[]}:null)
       .then(dados=>{
         if(cancelado||dados?.modo!=="originais"||!dados.fotos)return;
         const nomes=new Set(fotos.map(f=>f.nome));
         for(const imagem of dados.fotos){
           if(nomes.has(imagem.nome)&&imagem.url)originaisCache.current.set(imagem.nome,imagem.url);
         }
       }).catch(()=>{});
   },200);
   return()=>{cancelado=true;window.clearTimeout(timer)};
 },[carregando,slug,meta?.downloadAtivo,meta?.downloadPinNecessario,meta?.prova,meta?.etapa,fotos.length]);
 // Não baixar originais antes do cliente abrir uma fotografia.
 useEffect(()=>{
   if(aberta===null||qualidadeMobile||usarPreview||lightboxCarregando||!podeAquecerOriginais()||!conexaoParaPreload()||fotos.length<2)return;
   // Pré-carregar apenas a próxima depois que a foto atual estiver pronta.
   const seguinte=fotos[(aberta+1)%fotos.length];
   const timer=window.setTimeout(()=>{void prepararOriginal(seguinte.nome)},600);
   return()=>window.clearTimeout(timer);
 },[aberta,qualidadeMobile,usarPreview,lightboxCarregando,meta?.downloadAtivo,meta?.downloadPinNecessario,meta?.prova,meta?.etapa,fotos.length]);
 const saveTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const pendingSave=useRef<(()=>void)|null>(null);
 function scheduleSave(){
   if(saveTimer.current)return;
   pendingSave.current=()=>{void salvar(selecaoAtual.current,false,comentariosAtuais.current)};
   saveTimer.current=setTimeout(()=>pendingSave.current?.(),4000);
 }
 useEffect(()=>{
   const flush=()=>{if(document.hidden)pendingSave.current?.()};
   document.addEventListener("visibilitychange",flush);
   return ()=>{document.removeEventListener("visibilitychange",flush);pendingSave.current?.()};
 },[slug]);
 async function salvar(nomes:string[],fin:boolean,coments:Record<string,string>){if(saveTimer.current)clearTimeout(saveTimer.current);
 saveTimer.current=null;pendingSave.current=null;
 if(sample)return true;const executar=async()=>{for(let t=0;t<2;t++){try{const raw=JSON.stringify({galeria:slug,fotos:nomes,finalizada:fin,comentarios:coments});
 const compress=raw.length>128*1024&&typeof CompressionStream!=="undefined";
 const body=compress?await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("gzip"))).blob():raw;
 const r=await fetch("/api/galeria/selecao",{method:"POST",headers:{"Content-Type":compress?"application/gzip":"application/json"},body});if(r.ok){if(!fin)salvamentoPendente.current=null;return true}const d=await r.json().catch(()=>({error:"Não foi possível salvar."}));if(r.status>=500&&t===0){await new Promise(res=>setTimeout(res,800));continue}if(r.status===401){setMeta(m=>m?{...m,desbloqueada:false}:m);setFotos([]);setCapaUrl(null)}if(r.status===403&&d.error==="Link expirado."){setMeta(m=>m?{...m,linkExpirado:true}:m);setFotos([]);setCapaUrl(null)}setMensagem(d.error||"Não foi possível salvar a seleção.");if(!fin)salvamentoPendente.current={fotos:nomes,comentarios:coments};return false}catch{if(t===0){await new Promise(res=>setTimeout(res,800));continue}setMensagem("Não foi possível salvar a seleção. As alterações serão tentadas novamente quando a conexão voltar.");if(!fin)salvamentoPendente.current={fotos:nomes,comentarios:coments};return false}}return false};let resultado=false;const anterior=filaSalvamento.current,atual=anterior.then(async()=>{resultado=await executar()});filaSalvamento.current=atual.catch(()=>undefined);await atual;return resultado}
 async function alternar(nome:string){if(pixLocked||!meta||!meta.prova||isDelivered(meta)||encerrada()||finalizada)return;const atual=selecaoAtual.current,tem=atual.includes(nome);if(!tem&&meta.limite>0&&atual.length>=meta.limite&&!meta.vendaExtrasAtiva){setLimiteMsg(`Você já escolheu o máximo de ${meta.limite} foto${meta.limite===1?"":"s"}.${meta.extrasIndisponiveis?" As fotos extras estão indisponíveis no momento.":""}`);setTimeout(()=>setLimiteMsg(""),2600);return}const n=tem?atual.filter(x=>x!==nome):[...atual,nome];if(!n.length)setEscolhidas(false);selecaoAtual.current=n;setSelecionadas(n);if(fotos.length>120)scheduleSave();else await salvar(n,false,comentariosAtuais.current)}async function finalizar(){if(!meta||!meta.prova||isDelivered(meta)||!selecaoAtual.current.length||finalizada||encerrada()||finalizando||processandoCompra)return;const extras=meta.vendaExtrasAtiva&&meta.limite>0?Math.max(0,selecaoAtual.current.length-meta.limite):0;if(extras>0){setProcessandoCompra(true);const rascunhoOk=await salvar(selecaoAtual.current,false,comentariosAtuais.current);if(!rascunhoOk){setProcessandoCompra(false);return}try{const r=await fetch("/api/vendas/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({galeria:slug,fotos:selecaoAtual.current,preco:meta.precoFotoExtraCentavos})});const d=await r.json().catch(()=>({}));if(!r.ok||!d.pix)throw new Error(d.error||"Não foi possível iniciar o pagamento.");
 setConfirmandoFinalizacao(false);setProcessandoCompra(false);setMeta(m=>m?{...m,pix:d.pix}:m);return}catch(e){setMensagem(e instanceof Error?e.message:"Não foi possível iniciar o pagamento.");setProcessandoCompra(false);return}}setFinalizando(true);const ok=await salvar(selecaoAtual.current,true,comentariosAtuais.current);setFinalizando(false);if(ok){setFinalizada(true);setConfirmandoFinalizacao(false)}}async function comentar(){if(pixLocked||aberta===null||!meta?.prova||isDelivered(meta))return;const nome=fotos[aberta].nome;if(finalizada||encerrada())return;
 const texto=rascunho.trim();
 if((comentariosAtuais.current[nome]??"")===texto)return;
 const n={...comentariosAtuais.current,[nome]:texto};if(!texto)delete n[nome];comentariosAtuais.current=n;setComentarios(n);if(await salvar(selecaoAtual.current,false,n)){if(!sample)registrarEventoProduto("gallery_comment_added",{rota:window.location.pathname,entidade:"galeria",entidadeId:meta?.publicRef??slug,detalhes:{arquivo:nome,lista:"Seleção final",comentarios:Object.keys(n).length}})}else{setLimiteMsg("Não foi possível salvar o comentário.");setTimeout(()=>setLimiteMsg(""),3000)}}function encerrada(){return dataCalendarioExpirada(meta?.prazo)}function fmt(d:string){return new Date(`${d}T00:00:00`).toLocaleDateString("pt-BR")}function atualizarQuadroLightbox(i:number,origem?:HTMLImageElement){
  razaoLightbox.current=razaoFoto(fotos[i],origem);
  setQuadroLightbox(calcularQuadroFoto(razaoLightbox.current));
}
function atualizarZoomFoto(scale:number,x:number,y:number){
 const nivel=Math.max(1,Math.min(4,scale));
 const largura=quadroLightbox?.width||window.innerWidth;
 const altura=quadroLightbox?.height||window.innerHeight;
 const viewportWidth=window.innerWidth,viewportHeight=Math.min(window.innerHeight,window.visualViewport?.height||window.innerHeight);
 const limiteX=Math.max(0,(nivel*largura-viewportWidth)/2),limiteY=Math.max(0,(nivel*altura-viewportHeight)/2);
 const novo={scale:nivel,x:Math.max(-limiteX,Math.min(limiteX,x)),y:Math.max(-limiteY,Math.min(limiteY,y))};
 zoomAtual.current=novo;setZoomFoto(novo);
 if(nivel>1.01&&originalPermitido)setOriginalSolicitado(photoKey);
}
function resetarZoomFoto(){
 setLightboxFallback(null);setLightboxRetry(0);setOriginalSolicitado(null);setLightboxReady(null);setThumbLightbox(null);
 toqueFoto.current=null;ultimoToque.current=null;
 const novo={scale:1,x:0,y:0};zoomAtual.current=novo;setZoomFoto(novo);
}
function focoZoom(x:number,y:number,scale:number,anterior:number,tx:number,ty:number){
 const rect=document.querySelector(".gc-photo")?.getBoundingClientRect();
 const cx=rect?rect.left+rect.width/2:window.innerWidth/2,cy=rect?rect.top+rect.height/2:window.innerHeight/2;
 const fator=scale/Math.max(1,anterior);
 return {x:tx+(x-cx-tx)*(1-fator),y:ty+(y-cy-ty)*(1-fator)};
}
function alternarZoomFoto(x=window.innerWidth/2,y=window.innerHeight/2){const atual=zoomAtual.current;if(atual.scale>1.05){atualizarZoomFoto(1,0,0);return}const foco=focoZoom(x,y,2.5,atual.scale,atual.x,atual.y);atualizarZoomFoto(2.5,foco.x,foco.y)}
function distanciaToques(a:React.Touch,b:React.Touch){return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
function iniciarToqueFoto(e:React.TouchEvent<HTMLDivElement>){
 if((e.target as Element).closest("button,textarea,input")){toqueFoto.current=null;return}
 if(e.touches.length===2){
  const a=e.touches[0],b=e.touches[1],atual=zoomAtual.current;
  toqueFoto.current={mode:"pinch",x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,initialX:atual.x,initialY:atual.y,distancia:distanciaToques(a,b),escala:atual.scale};
  ultimoToque.current=null;return;
 }
 if(e.touches.length!==1){toqueFoto.current=null;return}
 const t=e.touches[0],atual=zoomAtual.current;
 toqueFoto.current={mode:atual.scale>1.01?"pan":"swipe",x:t.clientX,y:t.clientY,initialX:atual.x,initialY:atual.y};
}
function moverToqueFoto(e:React.TouchEvent<HTMLDivElement>){
 const g=toqueFoto.current;if(!g)return;
 if(e.touches.length===2){
  const a=e.touches[0],b=e.touches[1];if(g.mode!=="pinch"){iniciarToqueFoto(e);return}
  if(e.cancelable)e.preventDefault();
  const escala=(g.escala??1)*distanciaToques(a,b)/Math.max(1,g.distancia??1);
  const foco=focoZoom(g.x,g.y,Math.max(1,Math.min(4,escala)),g.escala??1,g.initialX,g.initialY);
  atualizarZoomFoto(escala,foco.x+(a.clientX+b.clientX)/2-g.x,foco.y+(a.clientY+b.clientY)/2-g.y);
 }else if(e.touches.length===1&&g.mode==="pan"&&zoomAtual.current.scale>1.01){
  if(e.cancelable)e.preventDefault();
  atualizarZoomFoto(zoomAtual.current.scale,g.initialX+e.touches[0].clientX-g.x,g.initialY+e.touches[0].clientY-g.y);
 }
}
function encerrarToqueFoto(e:React.TouchEvent<HTMLDivElement>){
 if(e.touches.length>0)return;
 const g=toqueFoto.current;toqueFoto.current=null;
 if(!g||e.changedTouches.length!==1)return;
 if(g.mode==="pinch"){ignorarCliqueAte.current=Date.now()+420;return;}
 const t=e.changedTouches[0],dx=t.clientX-g.x,dy=t.clientY-g.y;
 if((g.mode==="pan"||zoomAtual.current.scale>1.01)&&(Math.abs(dx)>14||Math.abs(dy)>14)){ignorarCliqueAte.current=Date.now()+420;ultimoToque.current=null;return;}
 if(Math.abs(dx)>54&&Math.abs(dx)>Math.abs(dy)*1.25){
  ultimoToque.current=null;ignorarCliqueAte.current=Date.now()+420;(dx<0?proxima:anterior)();return;
 }
 if(Math.abs(dx)>14||Math.abs(dy)>14){ignorarCliqueAte.current=Date.now()+420;return;}
 const agora=Date.now(),ultimo=ultimoToque.current;
 if(ultimo&&agora-ultimo.quando<320&&Math.hypot(t.clientX-ultimo.x,t.clientY-ultimo.y)<30){
  ultimoToque.current=null;ignorarCliqueAte.current=Date.now()+420;alternarZoomFoto(t.clientX,t.clientY);
 }else ultimoToque.current={x:t.clientX,y:t.clientY,quando:agora};
}
function navegarPorToqueLateral(e:React.MouseEvent<HTMLDivElement>){
 // A área lateral da tela navega somente no celular e sem zoom.
 // Ignorar click sintético após swipe, pinch ou pan impede saltos duplos.
 if(window.innerWidth>820||zoomAtual.current.scale>1.01)return false;
 if(Date.now()<ignorarCliqueAte.current)return true;
 if(e.clientX<window.innerWidth*.28){anterior();return true}
 if(e.clientX>window.innerWidth*.72){proxima();return true}
 return false;
}
function abrirFoto(i:number,origem?:HTMLImageElement){
  if(aberta===null){window.history.pushState({...window.history.state,foturaLightbox:true},"",window.location.href);lightboxHistorico.current=true}
  atualizarQuadroLightbox(i,origem);
  resetarZoomFoto();
  setThumbLightbox(origem?.complete&&origem.naturalWidth>0?{nome:fotos[i].nome,url:origem.currentSrc||origem.src,width:origem.naturalWidth,height:origem.naturalHeight}:null);
  setComentando(false);setAberta(i);
}
function fecharLightbox(){
  if(aberta===null)return;
  resetarZoomFoto();
  if(lightboxHistorico.current){window.history.back();return}
  setAberta(null);
}
function proxima(){
  if(aberta===null||!fotos.length)return;
  resetarZoomFoto();
  const indice=indices?.length?(indices.find(i=>i>aberta)??indices[0]):(aberta+1)%fotos.length;
  atualizarQuadroLightbox(indice);
  setComentando(false);setAberta(indice);
}
function anterior(){
  if(aberta===null||!fotos.length)return;
  resetarZoomFoto();
  const indice=indices?.length?([...indices].reverse().find(i=>i<aberta)??indices[indices.length-1]):(aberta-1+fotos.length)%fotos.length;
  atualizarQuadroLightbox(indice);
  setComentando(false);setAberta(indice);
}
function imagemFalhou(e:React.SyntheticEvent<HTMLImageElement>,foto:Foto){const img=e.currentTarget;if(imagensFalharam.current.has(foto.nome))return;imagensFalharam.current.add(foto.nome);img.style.opacity="0"}
 async function baixar(url:string,nome:string,signal?:AbortSignal){const r=await fetch(url,{signal});if(!r.ok)throw new Error();const b=await r.blob();if(signal?.aborted)throw new DOMException("Abortado","AbortError");const href=URL.createObjectURL(b),a=document.createElement("a");a.href=href;a.download=nome;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),4000)}async function urlDownload(nome:string,tipo:"individual"|"todos"){const r=await fetch(`/api/galeria/download?galeria=${encodeURIComponent(slug)}&arquivo=${encodeURIComponent(nome)}&tipo=${tipo}`,{cache:"no-store"});const d=await r.json().catch(()=>({}));if(r.status===401&&d.pinNecessario){setDownloadPendente({tipo,nome});setPinModal(true);throw new Error("PIN_NECESSARIO")}if(!r.ok||!d.url)throw new Error(d.error||"Não foi possível preparar o download.");return d.url as string}async function baixarComRenovacao(_url:string,nome:string,signal?:AbortSignal):Promise<boolean>{try{const url=await urlDownload(nome,"individual");await baixar(url,nome,signal);return true}catch(e){if(e instanceof Error&&e.message==="PIN_NECESSARIO")return false;throw e}}
 async function iniciarDownloadLightbox(nome:string){
  if(downloadFotoBusy.current)return;
  downloadFotoBusy.current=true;
  if(downloadFeedbackTimer.current!==null){window.clearTimeout(downloadFeedbackTimer.current);downloadFeedbackTimer.current=null}
  setDownloadFotoStatus({nome,fase:"baixando"});
  try{
   const iniciado=await baixarComRenovacao("",nome);
   setDownloadFotoStatus(iniciado?{nome,fase:"iniciado"}:null);
  }catch{
   setDownloadFotoStatus({nome,fase:"erro"});
  }finally{
   downloadFotoBusy.current=false;
   downloadFeedbackTimer.current=window.setTimeout(()=>setDownloadFotoStatus(null),1800);
  }
 }
 function interromperDownloads(){downloadAbort.current?.abort()}
 async function baixarTodas(){
  if(downloadAbort.current||!fotos.length)return;
  setZipOpen(true);setZipPlan(null);setZipError("");setZipRequested(false);setBaixandoTudo(true);
  const controller=new AbortController();downloadAbort.current=controller;
  try{
   const r=await fetch("/api/galeria/download?"+new URLSearchParams({galeria:slug,formato:"plano"}),{cache:"no-store",signal:controller.signal});
   const d=await r.json().catch(()=>({}));
   if(r.status===401&&d.pinNecessario){setZipOpen(false);setDownloadPendente({tipo:"todos"});setPinModal(true);return}
   if(!r.ok||typeof d.url!=="string"||!d.url.startsWith("/api/galeria/download?")||!d.total)throw new Error(d.error||"Não foi possível preparar o ZIP.");
   setZipPlan(d);
   registrarEventoProduto("gallery_download_all",{rota:window.location.pathname,entidade:"galeria",entidadeId:meta?.publicRef??slug,detalhes:{total:d.total,tamanho:"original",formato:"zip"}});
  }catch(e){if(!controller.signal.aborted)setZipError(e instanceof Error?e.message:"Não foi possível preparar o ZIP.")}
  finally{if(downloadAbort.current===controller){downloadAbort.current=null;setBaixandoTudo(false)}}
 }
 async function validarPinDownload(){if(!pinDownload.trim()||pinValidando)return;setPinValidando(true);setPinErro("");try{const r=await fetch("/api/galeria/download-pin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({galeria:slug,pin:pinDownload.trim()})});const d=await r.json().catch(()=>({}));if(!r.ok){setPinErro(d.error||"PIN incorreto.");return}const pendente=downloadPendente;setPinModal(false);setPinDownload("");setDownloadPendente(null);if(pendente?.tipo==="todos")void baixarTodas();else if(pendente?.nome)void iniciarDownloadLightbox(pendente.nome)}finally{setPinValidando(false)}}async function copiarLinkGaleria(){try{await navigator.clipboard.writeText(projectContext?.publicUrl||window.location.href);notify(projectContext?"Link do projeto copiado.":"Link da galeria copiado.")}catch{notify("Não foi possível copiar o link.","error")}}
 const filtrando=escolhidas&&meta&&isProof(meta);
 const indices=useMemo(()=>{
   const selecionadasSet=new Set(selecionadas);
   return filtrando?fotos.flatMap((f,i)=>selecionadasSet.has(f.nome)?[i]:[]):null
 },[filtrando,fotos,selecionadas]);
 const layout=projectContext?.appearance
 const columns=colunasGaleria===2?(layout?.mobile??2):(layout?.columns??4)
 const linhas=useMemo(()=>{
   const visiveis=indices?indices.slice(0,limiteVisiveis):fotos.slice(0,limiteVisiveis).map((_,i)=>i);
   const rows=[];
   for(let start=0;start<visiveis.length;start+=Math.max(1,columns)){
     rows.push(visiveis.slice(start,start+columns).map(i=>({f:fotos[i],i})));
   }
   return rows;
 },[indices,fotos,limiteVisiveis,columns]);
  if(carregando)return <PublicProjectLoadingScreen/>;if(naoAchou)return <div className="gc-center">Galeria não encontrada.<style>{css}</style></div>;if(!meta)return <div className="gc-center">{mensagem||"Galeria indisponível."}<style>{css}</style></div>;if(meta.linkExpirado)return <Gate titulo="Este link expirou" texto="O prazo de acesso a esta galeria terminou. Entre em contato com o fotógrafo para reabri-la."/>;if(meta.temSenha&&!meta.desbloqueada)return <GalleryAccess title={projectContext?.nome||meta.titulo} studio={projectContext?.studioName||perfil.nome} logo={perfil.logo} password={senha} error={senhaErro} busy={validando} onChange={value=>{setSenha(value);setSenhaErro("")}} enter={()=>void verificarSenha()}/>;
 const statusDownloadAtivo=aberta!==null&&downloadFotoStatus?.nome===fotos[aberta]?.nome?downloadFotoStatus.fase:null;
 const tituloProjeto=projectContext?.nome||meta.titulo;
 const atual=aberta===null?"":fotos[aberta]?.nome;
 const selecionadasSet=new Set(selecionadas);
 const escolhida=selecionadasSet.has(atual);
 const capaRender=projectContext?projectContext.capaUrl:(!capaUrl||heroPronto||capaUrl.startsWith("data:")?capaUrl:(capaPreviewUrl||capaUrl));
 const emProva=isProof(meta),bloqueado=pixLocked||!emProva||finalizada||encerrada(),podeBaixar=meta.downloadAtivo&&!emProva;
 const prazoEncerrado=emProva&&!finalizada&&meta.prazo&&encerrada() ? (
   <p className="gc-prazo off" role="status">
     <strong>Prazo de seleção encerrado</strong> ({fmt(meta.prazo)}).{" "}
     <span>Entre em contato com o fotógrafo para solicitar mais tempo e finalizar sua seleção.</span>
   </p>
 ) : null;

 return <div className={"gc-page "+publicCoverFont.variable+(protegendoCaptura?" capture-protected":"")}><style>{css}</style>
 <PublicProjectHero appearance={layout} color={projectContext?.heroColor||perfil.cor||"#F0EDF7"} imageUrl={capaRender} fallbackUrl={(projectContext?.capaPreservada??capaPreservada)?null:fotos.slice(0,3).find(f=>f.thumb&&f.thumb!==capaRender)?.thumb}
 studioName={projectContext?.studioName||perfil.nome} title={tituloProjeto} description={null}
 event={projectContext?.evento} variant={projectContext?projectContext.heroEstilo:perfil.heroAtivo?perfil.heroEstilo:null}/>
 <div className="gc-album-strip"><div className="gc-album-strip-inner"><div className="gc-album-identity">{perfil.logo&&<div className="gc-album-logo"><img src={perfil.logo} alt={perfil.nome||"Logo do fotógrafo"}/></div>}<div className="gc-album-meta"><div className="gc-album-title-row">{projectContext&&!projectContext.singleGallery?<label className="gc-gallery-switch" ref={seletorGaleria}><span className="sr-only">Trocar galeria</span><span className="gc-gallery-selected" aria-hidden="true">{projectContext.pastas.find(p=>p.id===projectContext.pastaAtivaId)?.titulo||meta.titulo}</span><select aria-label="Trocar galeria" value={projectContext.pastaAtivaId} onChange={e=>projectContext.onFolderChange(e.target.value)}><option value="">Visão geral do projeto</option>{projectContext.pastas.map(p=><option key={p.id} value={p.id}>{p.titulo}</option>)}</select><span className="gc-gallery-chevron" aria-hidden="true"><ChevronDownIcon size={14}/></span></label>:<strong>{tituloProjeto}</strong>}</div><span>{(projectContext&&!projectContext.singleGallery?tituloProjeto+" · ":"")+(perfil.nome||"Fotógrafo")}</span></div></div><div className="gc-album-actions"><span className="gc-photo-count">{falhaFotos?"Fotos indisponíveis":`${fotos.length} foto${fotos.length===1?"":"s"}`}</span><details className="gc-more" ref={menuMais}><summary aria-label="Mais opções"><MoreIcon size={19}/></summary><div className="gc-more-menu">
 {!bloqueado && fotos.length>1 && !finalizando && !processandoCompra &&
   <button type="button" onClick={async()=>{
     menuMais.current?.removeAttribute("open");
     if(meta.limite>0&&fotos.length>meta.limite&&!meta.vendaExtrasAtiva){
       notify("Esta galeria permite escolher até "+meta.limite+(meta.limite===1?" foto.":" fotos."),"warning");return;
     }
     const all=fotos.map(f=>f.nome);
     selecaoAtual.current=all;setSelecionadas(all);
     await salvar(all,false,comentariosAtuais.current);
   }}>Selecionar todas</button>}
 {fotos.length>1&&<button type="button" onClick={()=>{menuMais.current?.removeAttribute("open");abrirFoto(0);setCompare(true)}}><CompareIcon/>Comparar fotos</button>}{podeBaixar&&meta.downloadCompleto&&(baixandoTudo?<><div className="gc-more-progress">Preparando ZIP…</div><button type="button" onClick={e=>{interromperDownloads();(e.currentTarget.closest("details") as HTMLDetailsElement|null)?.removeAttribute("open")}}>Cancelar preparação</button></>:<button type="button" ref={botaoBaixarTodas} onClick={e=>{baixarTodas();(e.currentTarget.closest("details") as HTMLDetailsElement|null)?.removeAttribute("open")}}><DownloadIcon size={16}/>Baixar todas</button>)}<button type="button" onClick={async e=>{const menu=e.currentTarget.closest("details");await copiarLinkGaleria();menu?.removeAttribute("open")}}><span className="gc-menu-share"><ExternalLinkIcon size={16}/></span><span>{projectContext?"Copiar link do projeto":"Copiar link da galeria"}</span></button></div></details></div></div></div>
 {emProva&&!finalizada&&(pix?.status==="recusado"||pix?.status==="expirado")&&<div className="gc-notice" role="alert">Pedido {pix.status}. Extras não liberadas. Revise sua seleção. Se já pagou, fale com o fotógrafo antes de tentar novamente.</div>}
 <ActionFeedback message={mensagem} tone="error"/>{zipOpen&&podeBaixar&&meta.downloadCompleto&&<GalleryZipDialog plan={zipPlan} loading={baixandoTudo} error={zipError} requested={zipRequested} onClose={()=>{interromperDownloads();setZipOpen(false)}} onRetry={()=>void baixarTodas()} onRequest={()=>setZipRequested(true)}/>}{falhaFotos?<div className="gc-empty" role="alert"><p>Não foi possível carregar as fotos.</p><button type="button" className="gc-secondary" style={{marginTop:16}} onClick={()=>{clearCachedGalleryGrid(slug);void carregar(true)}}>Tentar novamente</button></div>:!fotos.length?<div className="gc-empty" role="status">{emptyGalleryMessage(meta,finalizada)}{prazoEncerrado}</div>:<main className="gc-body">{prazoEncerrado || (emProva&&meta.prazo&&!encerrada()&&<p className="gc-prazo">{`Seleção aberta até ${fmt(meta.prazo)}.`}</p>)}{emProva&&!bloqueado&&meta.vendaExtrasAtiva&&meta.limite>0&&<p className="gc-guide-pricing"><b>{`${meta.limite} foto${meta.limite===1?" incluída":"s incluídas"}`}</b> · <b>{`${new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format((meta.precoFotoExtraCentavos??0)/100)} por extra`}</b></p>}{emProva&&selecionadas.length>0&&<div className={ui.page}><div className={ui.tabs}>
 <button aria-pressed={!filtrando} onClick={()=>setEscolhidas(false)}>{`Todas · ${fotos.length}`}</button>
 <button aria-pressed={!!filtrando} onClick={()=>setEscolhidas(true)}>{`Escolhidas · ${selecionadas.length}`}</button>
 </div></div>}
 <div className="gc-grid" style={{"--photo-cols":columns,"--photo-gap":(layout?.gap??1)+"px"} as React.CSSProperties}>{linhas.map((linha,row)=><div className="gc-row" style={{width:(100*linha.length/columns)+"%"}} key={row}>{linha.map(({f,i})=>{const sel=emProva&&selecionadasSet.has(f.nome),pronta=Boolean(fotosProntas[f.nome]);return <article style={{flex:(f.largura&&f.altura?f.largura/f.altura:1)+" 1 0",minWidth:0}} className={"gc-card"+(sel?" sel":"")+(pronta?" loaded":"")} key={f.nome}><img ref={i===0?primeiraImagemSelecao:undefined} className={"gc-grid-img"+(pronta?" ready":"")} src={fonteGrade(f,slug,qualidadeMobile,i)} width={f.largura} height={f.altura} draggable={false} onLoad={e=>{e.currentTarget.style.removeProperty("opacity");(e.currentTarget.nextElementSibling as HTMLButtonElement).hidden=true;imagensFalharam.current.delete(f.nome);const largura=e.currentTarget.naturalWidth,altura=e.currentTarget.naturalHeight;if(!f.largura||!f.altura)setFotos(atual=>atual.map(item=>item.nome===f.nome&&(!item.largura||!item.altura)?{...item,largura,altura}:item));setFotosProntas(atual=>atual[f.nome]?atual:{...atual,[f.nome]:true})}} onError={e=>{const img=e.currentTarget;const fallback=urlPreviewGaleria(slug,f.nome,"grade");const atual=img.getAttribute("src")||"";if(!atual.startsWith("/api/fotos/preview?")&&!img.dataset.fallbackTried){img.dataset.fallbackTried="1";img.src=fallback;return}
     imagemFalhou(e,f);(img.nextElementSibling as HTMLButtonElement).hidden=false}} onClick={e=>abrirFoto(i,e.currentTarget)} onMouseEnter={()=>{
     if(qualidadeMobile||!podeAquecerOriginais()||!conexaoParaPreload())return;
     if(hoverOriginalTimer.current!==null)window.clearTimeout(hoverOriginalTimer.current);
     // Só especular o original se o cursor permanecer sobre a foto e a rede permitir.
     hoverOriginalTimer.current=window.setTimeout(()=>{
       hoverOriginalTimer.current=null;
       void prepararOriginal(f.nome,"high");
     },350);
   }} onMouseLeave={()=>{
     if(hoverOriginalTimer.current!==null){window.clearTimeout(hoverOriginalTimer.current);hoverOriginalTimer.current=null}
   }} loading={i<4?"eager":"lazy"} fetchPriority={i<2?"high":undefined} decoding="async" alt={"Foto "+numberOf(i)} tabIndex={0} role="button" aria-label={"Ampliar foto "+numberOf(i)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();abrirFoto(i,e.currentTarget)}}}/>
 <button type="button" hidden className="gc-preview-retry" onClick={e=>{
   const img=e.currentTarget.previousElementSibling as HTMLImageElement;
   e.currentTarget.hidden=true;imagensFalharam.current.delete(f.nome);
   img.src=urlPreviewGaleria(slug,f.nome,"grade")+"&retry="+Date.now();
 }}>Prévia indisponível. Tentar novamente</button>
 {emProva&&<div className={ui.page}><button ref={i===0?primeiraBolinhaSelecao:undefined} className={ui.heart} disabled={bloqueado} aria-pressed={sel} onClick={()=>alternar(f.nome)} aria-label={(sel?"Retirar foto ":"Selecionar foto ")+numberOf(i)}><Heart active={sel}/></button>
 {comentarios[f.nome]?.trim()&&<span aria-label="Com comentário" className={ui.badge}>✎</span>}</div>}</article>})}</div>)}</div>{(indices?.length??fotos.length)>limiteVisiveis&&<div ref={sentinelaFotos} className="gc-more-photos-sentinel" aria-hidden="true"/>}</main>}
 {emProva&&pix?.status==="aguardando_pix"&&pix.pix_codigo&&<PixDialog key={pix.id} order={pix} studio={perfil.nome||"o fotógrafo"} action={pixAction}/>}
 {emProva&&pix?.status==="pendente"&&<div role="status" className="gc-bar done" style={{width:"min(92vw, 600px)",borderRadius:20}}><span style={{overflowWrap:"anywhere"}}>PIX informado. <strong>Pedido nº {pixOrderReference(pix.id).short}</strong>. Aguarde a conferência do fotógrafo em até 1 dia útil. As extras chegam na publicação das finais.</span></div>}
 {emProva&&!bloqueado&&selecionadas.length>0&&<PhotoSelection photos={fotos} comments={comentarios} meta={meta} chosen={selecionadas}
 busy={finalizando||processandoCompra} paying={processandoCompra}
 review={confirmandoFinalizacao} setReview={setConfirmandoFinalizacao} remove={alternar} submit={finalizar}/>}
 {emProva&&finalizada&&<div className="gc-bar done"><CheckIcon size={16}/>{pix?.status==="pago"?"PIX aprovado. Extras disponíveis quando o fotógrafo publicar as finais.":`Seleção enviada — ${selecionadas.length} foto${selecionadas.length===1?"":"s"}`}</div>}{limiteMsg&&<div className="gc-toast" role="status" style={{zIndex:150}}>{limiteMsg}</div>}{projectContext&&<FirstAccessTour open={assistenteAberto} step={tutorialEtapa} selectorRef={seletorGaleria} menuRef={menuMais} downloadRef={botaoBaixarTodas} onNext={avancarTutorial} onClose={concluirTutorial}/>}{emProva&&<SelectionGuide open={guiaSelecaoAberto} step={guiaSelecaoEtapa} selectRef={primeiraBolinhaSelecao} photoRef={primeiraImagemSelecao} onNext={avancarGuiaSelecao} onClose={fecharGuiaSelecao}/>} {pinModal&&<div className="gc-confirm" role="presentation"><div className="gc-confirm-card"><div className="gc-confirm-icon"><ArrowDownIcon size={22}/></div><h2>PIN para download</h2><p>Digite o PIN informado pelo fotógrafo para liberar os arquivos.</p><input className="gc-input" inputMode="numeric" autoFocus value={pinDownload} onChange={e=>{setPinDownload(e.target.value.replace(/\D/g,"").slice(0,8));setPinErro("")}} onKeyDown={e=>{if(e.key==="Enter")void validarPinDownload()}} placeholder="PIN"/>{pinErro&&<div className="gc-erro">{pinErro}</div>}<div className="gc-confirm-actions"><button className="gc-confirm-cancel" onClick={()=>{setPinModal(false);setDownloadPendente(null);setPinErro("")}} disabled={pinValidando}>Cancelar</button><button className="gc-confirm-submit" onClick={()=>void validarPinDownload()} disabled={pinValidando}>{pinValidando?"Verificando…":"Liberar download"}</button></div></div></div>}<footer><GalleryCredit/></footer>{aberta!==null&&fotos[aberta]&&<div className={ui.page}>
 <div className={"gc-lightbox "+ui.viewer} role="dialog" aria-modal="true" aria-label={`Foto ${aberta+1} de ${fotos.length}`}>
 <div className={ui.viewerTop}><strong>{tituloProjeto}</strong><span>{`Foto ${numberOf(aberta)}`}</span></div>
 <button type="button" className={ui.close} autoFocus aria-label="Fechar foto" title="Fechar" onClick={e=>{e.stopPropagation();fecharLightbox()}}><CloseIcon size={20}/></button>{(indices?.length??fotos.length)>1&&<button type="button" aria-label="Foto anterior" title="Foto anterior" className={ui.prev} onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>{e.preventDefault();e.stopPropagation();anterior()}} onClick={e=>{e.stopPropagation();if(e.detail===0)anterior()}}><ChevronLeftIcon size={24}/></button>}<div className={ui.stage} onClick={e=>{if(zoomAtual.current.scale<=1.01&&!navegarPorToqueLateral(e))fecharLightbox()}} onTouchStart={iniciarToqueFoto} onTouchMove={moverToqueFoto} onTouchEnd={encerrarToqueFoto} onTouchCancel={()=>{toqueFoto.current=null}}>
 <div key={fotos[aberta].nome} onDoubleClick={e=>{e.stopPropagation();if(Date.now()>=ignorarCliqueAte.current)alternarZoomFoto(e.clientX,e.clientY)}} className={"gc-photo gc-photo-stable"+(zoomFoto.scale>1.01?" zoomed":"")+(lightboxCarregando?" pending":"")+(lightboxErro?" failed":"")} style={{width:quadroLightbox?.width,height:quadroLightbox?.height}} onClick={e=>{e.stopPropagation();navegarPorToqueLateral(e)}}>{!readyUrl&&(lightboxCarregando||lightboxErro)&&<img className="gc-photo-progress-preview" style={{transform:zoomFoto.scale>1.01?`translate(${zoomFoto.x}px,${zoomFoto.y}px) scale(${zoomFoto.scale})`:"none"}} src={fotos[aberta].thumb||fotos[aberta].url} alt="" aria-hidden="true" decoding="async" draggable={false}/>} {lightboxCarregando&&<span className="gc-photo-loading-a11y" role="status" aria-label="Carregando fotografia original" />}{lightboxErro&&<div className="gc-photo-error" role="status">Não foi possível carregar a foto em alta definição. <button type="button" onClick={e=>{e.stopPropagation();setLightboxFallback(null);setLightboxRetry(n=>n+1)}}>Tentar novamente</button></div>}{lightboxSources.map(url=>{const pronta=url===readyUrl||!lightboxCarregando;return <img key={url} className={pronta?"gc-photo-original":"gc-photo-original-pending"} src={url} style={{transform:zoomFoto.scale>1.01?`translate(${zoomFoto.x}px,${zoomFoto.y}px) scale(${zoomFoto.scale})`:"none"}} fetchPriority="high" decoding="async" draggable={false} alt={pronta?"Foto ampliada":""} aria-hidden={!pronta||undefined} onLoad={()=>{if(url===candidateUrl){setLightboxReady({key:photoKey,url});setLightboxCarregando(false)}}} onError={()=>{if(url===candidateUrl)falhaLightbox();else if(url===readyUrl)setLightboxReady(null)}}/>})}</div>{(indices?.length??fotos.length)>1&&<button type="button" aria-label="Próxima foto" title="Próxima foto" className={ui.next} onPointerDown={e=>e.stopPropagation()} onPointerUp={e=>{e.preventDefault();e.stopPropagation();proxima()}} onClick={e=>{e.stopPropagation();if(e.detail===0)proxima()}}><ChevronRightIcon size={24}/></button>}</div>
 <div className={ui.viewerBottom}>
 {emProva&&bloqueado&&comentarios[atual]&&<p>{comentarios[atual]}</p>}
 {!bloqueado&&comentando&&<textarea autoFocus aria-label="Comentário da foto" maxLength={2000} value={rascunho} onChange={e=>setRascunho(e.target.value)} placeholder="Anote um detalhe para o fotógrafo" onBlur={()=>void comentar()}/>}
 <div className={ui.actions}>
 {fotos.length>1&&!comentando&&<button aria-label="Comparar fotos" title="Comparar fotos" onClick={()=>{resetarZoomFoto();setCompare(true)}}><CompareIcon/></button>}
 {!bloqueado&&<>
 <button aria-expanded={comentando} onClick={()=>{if(comentando)void comentar();else setRascunho(comentarios[atual]??"");setComentando(!comentando)}}>{comentando?"Concluir comentário":comentarios[atual]?"Editar comentário":"Comentar"}</button>
 <button aria-pressed={escolhida} onClick={()=>alternar(atual)}><Heart active={escolhida}/>{escolhida?"Escolhida":"Escolher"}</button></>}
 {podeBaixar&&meta.downloadIndividual&&<button type="button"  data-state={statusDownloadAtivo||"idle"} disabled={statusDownloadAtivo==="baixando"} aria-busy={statusDownloadAtivo==="baixando"} aria-label={statusDownloadAtivo==="baixando"?"Preparando download da foto":statusDownloadAtivo==="iniciado"?"Download iniciado":statusDownloadAtivo==="erro"?"Tentar baixar foto novamente":"Baixar foto original"} title={statusDownloadAtivo==="baixando"?"Preparando download…":statusDownloadAtivo==="iniciado"?"Download iniciado":statusDownloadAtivo==="erro"?"Tentar novamente":"Baixar original"} onClick={e=>{e.stopPropagation();void iniciarDownloadLightbox(fotos[aberta].nome)}}>{statusDownloadAtivo==="baixando"?<span className="gc-download-spinner" aria-hidden="true"/>:statusDownloadAtivo==="iniciado"?<span className="gc-download-confirm" aria-hidden="true"><CheckIcon size={18}/></span>:statusDownloadAtivo==="erro"?<span className="gc-download-error-icon" aria-hidden="true">!</span>:"Baixar foto"}</button>}</div>
 {compare&&!protegendoCaptura&&<Compare initial={aberta} photos={fotos} selected={selecionadas} toggle={bloqueado?undefined:alternar} close={()=>setCompare(false)} notice={limiteMsg} src={f=>sample?f.thumb:urlPreviewGaleria(slug,f.nome,"lightbox")+"&v=3"}/>}
 <PhotoStrip photos={fotos} index={aberta} indices={indices} open={abrirFoto}/>
 </div></div></div>}
 {protegendoCaptura&&<div className="gc-capture-shield">Conteúdo protegido</div>}</div>}
export default function GaleriaClientePage(){return <GaleriaClienteView/>}
function Gate({titulo,texto}:{titulo:string;texto:string}){return <div className="gc-gate"><style>{css}</style><div className="gc-gate-card"><h1>{titulo}</h1><p>{texto}</p><small><GalleryCredit/></small></div></div>}
const css=`
html body .gc-page .gc-row{display:flex;gap:var(--photo-gap)} html body .gc-page .gc-grid{background:transparent!important;grid-template-columns:1fr!important;gap:var(--photo-gap)!important}
html body .gc-page .gc-grid-col{gap:var(--photo-gap)!important}
/* vercel-redeploy-2026-09-21 *//* gallery-footer-final-sync */ /* gallery-load-stability-v2 */
.gc-download-icon{display:block;flex:none}\n.gc-tour{position:fixed;inset:0;z-index:180;pointer-events:auto}.gc-tour:before{content:"";position:absolute;inset:0;background:transparent;backdrop-filter:none}.gc-tour-spotlight{position:fixed;z-index:181;box-sizing:border-box;border:3px solid #fff;border-radius:14px;box-shadow:0 0 0 9999px rgba(8,7,18,.38),0 0 0 6px rgba(112,91,255,.42),0 10px 40px rgba(0,0,0,.28);pointer-events:none;transition:top .24s ease,left .24s ease,width .24s ease,height .24s ease}.gc-tour-card{position:fixed;z-index:182;left:50%;bottom:22px;transform:translateX(-50%);width:min(360px,calc(100vw - 24px));box-sizing:border-box;padding:20px;border:1px solid rgba(255,255,255,.28);border-radius:var(--ft-radius-panel);background:#17152a;color:#fff;box-shadow:var(--ft-shadow-modal);animation:gc-tour-pop .22s ease}.gc-tour-progress{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;color:#aaa6c5;font-size:var(--ft-font-xs);font-weight:800;letter-spacing:.14em}.gc-tour-progress>div{display:flex;gap:5px}.gc-tour-progress i{display:block;width:22px;height:4px;border-radius:999px;background:#39354e}.gc-tour-progress i.on{background:linear-gradient(90deg,#3ba7ff,#7457ff)}.gc-tour-card h2{margin:0 0 8px;font-size:21px;line-height:1.12;letter-spacing:-.025em}.gc-tour-card p{margin:0;color:#c8c4da;font-size:13px;line-height:1.5}.gc-tour-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:18px}.gc-tour-actions button{min-height:40px;padding:0 14px;border-radius:var(--ft-radius-control);font:700 var(--ft-font-sm)/1 inherit;cursor:pointer}.gc-tour-skip{border:1px solid #3d3955;background:transparent;color:#aaa6c5}.gc-tour-next{border:0;background:var(--ft-brand-gradient);color:#fff}.gc-tour-next span{display:inline-grid;place-items:center;margin-left:5px}@keyframes gc-tour-pop{from{opacity:0;transform:translate(-50%,8px) scale(.98)}to{opacity:1;transform:translateX(-50%)}}@media(max-width:720px){.gc-tour-card{padding:17px;border-radius:var(--ft-radius-panel)}.gc-tour-card h2{font-size:19px}.gc-tour-card p{font-size:12.5px}.gc-tour-spotlight{border-radius:var(--ft-radius-card)}}
.gc-page .gc-hero .gc-info h1{font-weight:500!important;letter-spacing:-.035em}
.gc-page .gc-hero.gc-project-hero .gc-hero-wrap{min-height:40vh!important;padding:58px 32px!important;flex-direction:row!important;text-align:left!important;gap:52px!important}
@media(min-width:721px){.gc-page .gc-hero.gc-project-hero .gc-hero-wrap{min-height:min(68vh,760px)!important;box-sizing:border-box!important}}
@media(max-width:720px){.gc-page .gc-hero.gc-project-hero .gc-hero-wrap{min-height:34vh!important;padding:44px 20px!important;flex-direction:column!important;text-align:center!important;gap:22px!important}}
.gc-hero-bg{transition:opacity .18s ease,filter .18s ease;background-size:cover;background-position:center center;background-repeat:no-repeat;transform:none}
.gc-hero-bg.preview{filter:blur(10px) saturate(.92);transform:none}
.gc-hero-bg.ready{filter:none;transform:none}
.gc-card{contain:none!important;background:var(--ft-surface-muted)!important}
.gc-card>img{content-visibility:visible!important}
.gc-grid-img{opacity:0;transition:none}
.gc-grid-img.ready{opacity:1}
.gc-card .gc-preview-retry:not([hidden]){position:absolute;inset:0;z-index:3;display:block;width:100%;height:100%;padding:4px;background:var(--ft-surface-muted);color:var(--ft-text);border:0;cursor:pointer;font-size:clamp(10px,2vw,14px);overflow:auto}
.gc-card:not(.loaded){aspect-ratio:4/3;background:var(--ft-surface-muted)!important;animation:none}
.gc-card.loaded{aspect-ratio:auto}
@keyframes gc-skeleton{0%{background-position:100% 0}100%{background-position:-120% 0}}
.gc-album-identity{min-width:0;display:flex;align-items:center;gap:13px}
.gc-album-logo{width:44px;height:44px;flex:none;display:grid;place-items:center;overflow:hidden;border:1px solid #ddd6eb;border-radius:var(--ft-radius-card);background:#fff;box-shadow:0 4px 14px rgba(55,45,88,.06)}
.gc-album-logo img{display:block;width:100%;height:100%;object-fit:contain}
.gc-album-strip{position:relative;z-index:20;width:100%;background:linear-gradient(180deg,var(--ft-surface) 0%,#f5f1fa 100%);border-top:1px solid rgba(255,255,255,.75);border-bottom:1px solid #d8d1e7;box-shadow:0 8px 26px rgba(55,45,88,.055)}
.gc-album-strip-inner{min-height:88px;width:100%;box-sizing:border-box;padding:0 clamp(20px,3vw,48px);display:flex;align-items:center;justify-content:space-between;gap:22px}
.gc-album-meta{min-width:0;display:grid;gap:4px}.gc-album-title-row{min-width:0;display:flex;align-items:center}.gc-album-meta strong{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#20253a;font-size:15px;line-height:1.15;font-weight:800;letter-spacing:-.2px}.gc-album-meta>span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#76798e;font-size:10px;line-height:1.2;font-weight:700;letter-spacing:.1em;text-transform:uppercase}.gc-gallery-switch{position:relative;display:inline-flex;align-items:center;gap:8px;min-width:0;max-width:100%;line-height:1.15;cursor:pointer}.gc-gallery-selected{display:block;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#20253a;font-size:15px;font-weight:800;letter-spacing:-.2px;line-height:1.15}.gc-gallery-switch select{position:absolute;inset:0;width:100%;height:100%;min-height:0;max-width:none;appearance:none;-webkit-appearance:none;opacity:0;cursor:pointer}.gc-gallery-switch:focus-within{outline:2px solid #9f90cb;outline-offset:4px;border-radius:3px}.gc-gallery-switch:hover .gc-gallery-selected{color:#3d365f}.gc-gallery-chevron{display:grid;place-items:center;flex:none;color:#777096;width:14px;height:14px;pointer-events:none}.sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}
.gc-album-actions{display:flex;align-items:center;gap:9px;flex:none}.gc-photo-count{height:30px;display:inline-flex;align-items:center;justify-content:center;padding:0 10px;border:1px solid #ddd6eb;border-radius:999px;background:rgba(255,255,255,.66);color:#5e647a;font-size:10px;line-height:1;font-weight:700;white-space:nowrap;box-shadow:0 2px 8px rgba(55,45,88,.035)}
.gc-more{position:relative}.gc-more summary{display:grid;place-items:center;list-style:none;width:42px;height:42px;display:grid;place-items:center;box-sizing:border-box;border:1px solid #d9d2e8;border-radius:50%;background:#fff;color:#32384f;font-size:23px;line-height:1;cursor:pointer;user-select:none;box-shadow:0 3px 10px rgba(55,45,88,.05);transition:background .16s,border-color .16s,box-shadow .16s,transform .16s}.gc-more summary::-webkit-details-marker{display:none}.gc-more summary:hover{background:#f0ecf8;border-color:#cfc5e2;box-shadow:0 5px 16px rgba(55,45,88,.08);transform:translateY(-1px)}.gc-more[open] summary{background:#ece7f6;border-color:#c9bfe0;box-shadow:0 5px 16px rgba(55,45,88,.09)}
.gc-more-menu{position:absolute;top:48px;right:0;z-index:80;width:236px;padding:7px;box-sizing:border-box;border:1px solid #d9d2e8;border-radius:14px;background:rgba(252,250,254,.98);box-shadow:0 18px 48px rgba(43,35,70,.18);backdrop-filter:blur(16px);overflow:hidden}
.gc-more-menu button{width:100%;min-height:44px;display:flex;align-items:center;gap:10px;padding:9px 11px;box-sizing:border-box;border:0;border-radius:var(--ft-radius-control);background:transparent;color:#343a50;font:700 12px/1.2 inherit;text-align:left;cursor:pointer;transition:background .14s,color .14s}.gc-more-menu button:hover{background:#eee9f7;color:#24293e}.gc-more-menu button svg{flex:none}.gc-more-progress{padding:8px 11px 9px;color:#73778c;font-size:var(--ft-font-sm);font-weight:700}.gc-menu-share{display:grid;place-items:center;width:16px;display:inline-grid;place-items:center;color:#5d58b7;font-size:16px;line-height:1}
.gc-body{padding-top:0!important}
@media(max-width:820px){.gc-brand-hero{display:none!important}.gc-album-strip-inner{min-height:82px;padding:0 14px;gap:10px}.gc-album-identity{gap:9px;flex:1}.gc-album-logo{width:40px;height:40px;border-radius:10px}.gc-album-meta{gap:3px;min-width:0;flex:1}.gc-album-meta strong{font-size:14px;letter-spacing:-.1px}.gc-album-meta>span{font-size:var(--ft-font-xs);letter-spacing:.08em}.gc-gallery-selected{font-size:14px;letter-spacing:-.1px}.gc-album-actions{gap:6px}.gc-photo-count{height:30px;padding:0 8px;font-size:var(--ft-font-xs)}.gc-more summary{width:42px;height:42px;font-size:20px}.gc-more-menu{top:44px;right:0;width:min(226px,calc(100vw - 20px));border-radius:var(--ft-radius-card)}.gc-more-menu button{min-height:44px;font-size:var(--ft-font-sm)}}
@media(max-width:540px){.gc-album-strip-inner{align-items:center;padding:0 10px;gap:8px}.gc-album-logo{display:grid;width:38px;height:38px}.gc-album-identity{gap:7px}.gc-gallery-selected{font-size:13.5px}.gc-album-meta>span{font-size:var(--ft-font-xs)}.gc-photo-count{display:inline-flex;height:30px;padding:0 7px;font-size:var(--ft-font-xs)}.gc-more summary{width:42px;height:42px}}
@media(max-width:420px){.gc-album-strip-inner{padding:0 8px;gap:6px}.gc-album-identity{gap:6px}.gc-album-logo{width:34px;height:34px}.gc-album-meta strong{font-size:12px}.gc-album-meta>span{font-size:var(--ft-font-xs)}.gc-gallery-selected{font-size:12px}.gc-album-actions{gap:4px}.gc-photo-count{height:30px;padding:0 6px;font-size:var(--ft-font-xs)}.gc-more summary{width:42px;height:42px;font-size:19px}}
.gc-page,.gc-center,.gc-gate{min-height:100vh;background:var(--ft-bg-start);color:var(--ft-text)}.gc-center,.gc-gate{display:flex;align-items:center;justify-content:center;padding:24px}.gc-gate-card{width:min(380px,100%);padding:34px 28px;text-align:center;background:var(--ft-surface);border:1px solid var(--ft-border-soft);border-radius:var(--ft-radius-panel)}.gc-input{width:100%;box-sizing:border-box;padding:13px;margin-top:12px;background:var(--ft-surface-muted);border:1px solid var(--ft-border);border-radius:var(--ft-radius-card);color:var(--ft-text);text-align:center}.gc-primary{width:100%;padding:13px;margin-top:14px;border:0;border-radius:var(--ft-radius-card);color:#fff;font-weight:700;background:linear-gradient(90deg,var(--ft-brand-blue),var(--ft-brand-purple))}.gc-erro{margin-top:10px;color:var(--ft-danger)}.gc-hero{position:relative;overflow:hidden}.gc-hero-bg{position:absolute;inset:0;background-size:cover;background-position:center}.gc-hero-bg:after{content:'';position:absolute;inset:0;background:rgba(7,7,16,.58)}.gc-hero-wrap{position:relative;max-width:1120px;min-height:40vh;margin:auto;padding:58px 32px;display:flex;align-items:center;gap:52px}.gc-brand{min-width:260px;text-align:center}.gc-brand img{max-height:160px;max-width:280px}.gc-brand span{font-size:46px;font-weight:800}.gc-info{flex:1}.gc-info h1{font-size:clamp(30px,5vw,58px);margin:12px 0}.gc-body{width:100%;max-width:none;margin:0;padding:0 0 34px}.gc-prazo,.gc-hint{margin-left:clamp(14px,2vw,30px);margin-right:clamp(14px,2vw,30px);margin-top:16px}.gc-head{display:flex;align-items:center;justify-content:space-between;min-height:66px;padding:0 clamp(16px,2.2vw,34px);margin:0;border-top:2px solid #d3cbe5;border-bottom:0}.gc-head h2{margin:0;font-size:14px}.gc-head h2 span{color:#85879a;font-weight:600}.gc-head-bottom .gc-secondary{padding:7px 12px;border-radius:var(--ft-radius-control)}.gc-secondary{display:inline-flex;align-items:center;gap:7px;padding:9px 15px;border:1px solid rgba(74,108,247,.5);background:rgba(74,108,247,.10);color:#45406E;border-radius:10px}.gc-prazo,.gc-hint{padding:12px 16px;border:1px solid rgba(74,108,247,.22);background:rgba(74,108,247,.07);border-radius:var(--ft-radius-card);color:var(--ft-text-secondary);font-size:13px}.gc-hint-secondary{display:inline-block;margin-top:5px;color:#737A94}.gc-grid{display:grid!important;width:100%;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;align-items:start;background:var(--ft-border-soft);line-height:0}.gc-grid-col{display:flex!important;min-width:0;flex-direction:column;gap:1px}.gc-card{position:relative;display:inline-block;width:100%;margin:0!important;break-inside:avoid;vertical-align:top;border:0;border-radius:0;overflow:hidden;background:var(--ft-surface);box-shadow:inset 0 0 0 1px rgba(33,37,58,.12)}.gc-card.sel{border-color:transparent;box-shadow:inset 0 0 0 2px #6177e8}.gc-card>img{display:block;width:100%;height:auto;cursor:zoom-in;user-select:none;-webkit-user-drag:none}.gc-select,.gc-download{position:absolute;z-index:3;width:42px;height:42px;display:grid;place-items:center;box-sizing:border-box;padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.45);background:rgba(11,11,26,.6);color:#fff;cursor:pointer;line-height:1}.gc-select:hover,.gc-download:hover{background:rgba(28,28,48,.82);border-color:rgba(255,255,255,.68)}.gc-select:focus-visible,.gc-download:focus-visible{outline:2px solid #fff;outline-offset:2px}.gc-select{display:grid;place-items:center;top:12px;left:12px}.gc-select.on{background:#4a6cf7}.gc-download{right:12px;bottom:12px}.gc-comment{position:absolute;left:13px;bottom:13px;color:#7ea2ff}.gc-wm{position:absolute;inset:-100%;pointer-events:none;transform:rotate(-28deg);transform-origin:center;background-repeat:repeat!important}.gc-bar{position:fixed;z-index:45;left:50%;bottom:22px;transform:translateX(-50%);display:flex;align-items:center;gap:14px;padding:10px 12px 10px 22px;background:rgba(16,16,34,.94);border:1px solid #2a2d4a;border-radius:999px}.gc-bar button,.gc-confirm-submit{border:0;background:linear-gradient(90deg,var(--ft-brand-blue),var(--ft-brand-purple));color:#fff;font-weight:700}.gc-bar button{padding:10px 18px;border-radius:999px}.gc-bar.done{display:flex;align-items:center;justify-content:center;gap:7px;color:var(--ft-success);padding:13px 22px}.gc-toast{position:fixed;z-index:46;bottom:90px;left:50%;transform:translateX(-50%);background:#d84b4b;padding:10px 18px;border-radius:999px}.gc-notice,.gc-empty{text-align:center;color:var(--ft-text-muted);padding:40px}.gc-page footer{text-align:center;padding:0 24px 34px;color:#40455f}.gc-lightbox{position:fixed;inset:0;z-index:80;background:rgba(4,4,10,.96);display:flex;align-items:center;justify-content:center;padding:26px 30px 104px}.gc-photo{position:relative;max-width:90vw;max-height:calc(100vh - 150px);overflow:hidden;border-radius:var(--ft-radius-card);display:grid;place-items:center}.gc-photo img{display:block;max-width:90vw;max-height:calc(100vh - 150px);border-radius:var(--ft-radius-card);user-select:none;-webkit-user-drag:none}.gc-photo-loading{width:min(420px,70vw);height:min(560px,68vh);display:grid;place-items:center;border-radius:var(--ft-radius-card);background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08)}.gc-photo-loading-overlay{position:absolute;inset:0;z-index:2;display:grid;place-items:center;background:rgba(4,4,10,.28);pointer-events:none}.gc-lightbox-count{position:absolute;top:22px;left:22px;z-index:6;min-width:54px;height:34px;display:inline-flex;align-items:center;justify-content:center;padding:0 10px;box-sizing:border-box;border:1px solid rgba(255,255,255,.16);border-radius:999px;background:rgba(20,20,36,.62);color:rgba(255,255,255,.86);font-size:var(--ft-font-sm);font-weight:700;backdrop-filter:blur(10px)}.gc-spinner{width:28px;height:28px;border:2px solid rgba(255,255,255,.18);border-top-color:#fff;border-radius:50%;animation:gc-spin .7s linear infinite}@keyframes gc-spin{to{transform:rotate(360deg)}}.gc-close,.gc-nav,.gc-lightbox-download,.gc-lightbox-hd{position:absolute;z-index:6;display:grid;place-items:center;box-sizing:border-box;padding:0;border:1px solid rgba(255,255,255,.2);background:rgba(20,20,36,.72);color:#fff;cursor:pointer;line-height:1;transition:background .15s,border-color .15s,transform .15s}.gc-close:hover,.gc-nav:hover,.gc-lightbox-download:hover,.gc-lightbox-hd:hover{background:rgba(42,42,68,.9);border-color:rgba(255,255,255,.34)}.gc-close:focus-visible,.gc-nav:focus-visible,.gc-lightbox-download:focus-visible,.gc-lightbox-hd:focus-visible{outline:2px solid #fff;outline-offset:3px}.gc-close{display:grid;place-items:center;top:20px;right:20px;width:44px;height:44px;border-radius:var(--ft-radius-card);font-size:25px}.gc-lightbox-hd{top:20px;right:74px;width:44px;height:44px;border-radius:var(--ft-radius-card);font:800 11px/1 inherit;letter-spacing:.04em}.gc-lightbox-hd:disabled{opacity:.55;cursor:default}.gc-lightbox-download{top:20px;right:128px;width:44px;height:44px;border-radius:var(--ft-radius-card)}.gc-lightbox-download svg{display:block;margin:0}.gc-nav{display:grid;place-items:center;top:50%;width:50px;height:50px;border-radius:50%;font-size:34px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transform:translateY(-50%)}.gc-nav.prev{left:18px}.gc-nav.next{right:18px}.gc-com{position:absolute;bottom:20px;left:50%;transform:translateX(-50%);width:min(560px,calc(100vw - 32px));min-height:44px;box-sizing:border-box;display:flex;align-items:center;gap:7px;padding:6px 7px;background:rgba(16,16,34,.96);border:1px solid rgba(255,255,255,.14);border-radius:var(--ft-radius-card)}.gc-photo-quality-status{position:absolute;z-index:6;bottom:12px;left:50%;transform:translateX(-50%);padding:7px 12px;border-radius:999px;background:rgba(10,10,20,.7);color:#fff;font-size:10px;line-height:1.3;font-weight:600;white-space:nowrap;pointer-events:none;backdrop-filter:blur(6px)}.gc-com textarea{flex:1;height:32px;background:transparent;border:0;outline:0;color:#fff;padding:7px 8px;resize:none}.gc-com button{height:40px;border:0;border-radius:var(--ft-radius-control);background:linear-gradient(90deg,var(--ft-brand-blue),var(--ft-brand-purple));color:#fff;padding:0 13px;font-weight:700}.gc-com p{margin:4px 8px}.gc-confirm{position:fixed;inset:0;z-index:140;background:rgba(3,3,12,.82);display:flex;align-items:center;justify-content:center;padding:20px}.gc-confirm-card{width:min(420px,100%);padding:28px;background:#EEEAF8;border:1px solid #2b2b48;border-radius:var(--ft-radius-panel);text-align:center}.gc-confirm-icon{font-size:24px;color:var(--ft-success)}.gc-extra-total{display:flex;align-items:center;justify-content:space-between;gap:18px;margin:16px 0 0;padding:13px 14px;border:1px solid rgba(97,119,232,.28);border-radius:var(--ft-radius-card);background:rgba(97,119,232,.08)}.gc-extra-total span{font-size:var(--ft-font-sm);color:#8e94ab}.gc-extra-total strong{font-size:18px;color:var(--ft-text)}.gc-confirm-actions{display:flex;gap:9px;margin-top:22px}.gc-confirm-actions button{flex:1;padding:11px;border-radius:10px}.gc-confirm-cancel{border:1px solid var(--ft-border);background:var(--ft-surface);color:var(--ft-text-secondary)}.gc-capture-shield{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:var(--ft-bg-start);color:var(--ft-text-muted);font-size:13px;letter-spacing:.12em;text-transform:uppercase}.capture-protected .gc-card img,.capture-protected .gc-photo img{filter:blur(28px) brightness(.25)}
@media(max-width:820px){.gc-hero-wrap{min-height:34vh;flex-direction:column;text-align:center;gap:22px;padding:44px 20px}.gc-brand{min-width:0}.gc-brand img{max-height:110px}.gc-body{padding:0 0 24px}.gc-prazo,.gc-hint{margin-left:10px;margin-right:10px}.gc-head{min-height:60px;padding:0 12px;margin:0}.gc-head h2{font-size:13px}.gc-head-bottom .gc-secondary{min-height:38px;padding:6px 10px;font-size:12px}.gc-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:1px!important}.gc-card:not(.loaded){aspect-ratio:4/3}.gc-nav{width:48px;height:48px}.gc-nav.prev{left:8px}.gc-nav.next{right:8px}.gc-photo,.gc-photo img{max-width:95vw;max-height:calc(100vh - 142px)}.gc-lightbox{padding:22px 10px 96px}.gc-com{bottom:14px;width:calc(100vw - 20px)}.gc-bar{max-width:92vw}}

/* Visual refinado do acervo e do lightbox; mantém só miniaturas na grade. */





.gc-lightbox{background:radial-gradient(ellipse 82% 74% at 50% 44%,#1a1924 0%,#08080e 75%,#05050a 100%);padding:96px 56px 92px}
.gc-lightbox-meta{position:absolute;z-index:7;top:24px;left:clamp(20px,3.1vw,52px);display:flex;align-items:center;gap:15px;pointer-events:none}
.gc-lightbox-eyebrow{color:rgba(255,255,255,.58);font-size:10px;letter-spacing:.21em;font-weight:700}
.gc-lightbox .gc-lightbox-count{position:static;display:flex;gap:9px;align-items:center;min-width:0;height:auto;margin:0;padding:0;border:0;border-radius:0;background:none;box-shadow:none;color:#fff;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.065em}
.gc-lightbox-count i{font-style:normal;opacity:.35}
.gc-lightbox .gc-close,.gc-lightbox .gc-lightbox-download{top:18px;width:46px;height:46px;min-width:46px;min-height:46px;max-width:46px;max-height:46px;aspect-ratio:1/1;flex:0 0 46px;box-sizing:border-box;border:1px solid rgba(255,255,255,.16);border-radius:14px;background:rgba(255,255,255,.08);color:#fff;backdrop-filter:blur(8px);transition:background .18s ease,border-color .18s ease}
.gc-lightbox .gc-close{right:clamp(20px,3.1vw,52px)}
.gc-lightbox .gc-lightbox-download{right:calc(clamp(20px,3.1vw,52px) + 56px)}
.gc-lightbox .gc-close:hover,.gc-lightbox .gc-lightbox-download:hover{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.38)}
.gc-lightbox .gc-photo{max-width:calc(100vw - 170px);max-height:calc(100dvh - 185px);border-radius:8px;background:#101015;box-shadow:0 26px 95px rgba(0,0,0,.32)}
.gc-lightbox .gc-photo img{max-width:calc(100vw - 170px);max-height:calc(100dvh - 185px);border-radius:8px;object-fit:contain}
.gc-lightbox .gc-nav{width:48px;height:60px;border:1px solid rgba(255,255,255,.16);border-radius:16px;background:rgba(255,255,255,.07);color:#fff;backdrop-filter:blur(8px)}
.gc-lightbox .gc-nav.prev{left:clamp(8px,2.2vw,36px)}
.gc-lightbox .gc-nav.next{right:clamp(8px,2.2vw,36px)}
.gc-lightbox .gc-nav:hover{background:rgba(255,255,255,.17)}
.gc-lightbox .gc-photo-quality-status{bottom:14px;font-size:11px;padding:8px 13px}


@media(max-width:820px){
  .gc-lightbox{padding:calc(86px + env(safe-area-inset-top,0px)) 8px calc(76px + env(safe-area-inset-bottom,0px))}
  .gc-lightbox-meta{top:calc(24px + env(safe-area-inset-top,0px));left:16px;gap:9px}
  .gc-lightbox-eyebrow{font-size:10px;letter-spacing:.12em}
  .gc-lightbox .gc-lightbox-count{font-size:12px;gap:6px}
  .gc-lightbox .gc-close,.gc-lightbox .gc-lightbox-download{top:calc(17px + env(safe-area-inset-top,0px));width:43px;height:43px;border-radius:13px}
  .gc-lightbox .gc-close{right:14px}
  .gc-lightbox .gc-lightbox-download{right:65px}
  .gc-lightbox .gc-photo,.gc-lightbox .gc-photo img{max-width:calc(100vw - 20px);max-height:calc(100dvh - 174px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));border-radius:5px}
  .gc-lightbox .gc-nav{width:39px;height:52px;border-radius:12px}
  .gc-lightbox .gc-nav.prev{left:6px}
  .gc-lightbox .gc-nav.next{right:6px}
  .gc-bar{bottom:calc(16px + env(safe-area-inset-bottom,0px));max-width:calc(100vw - 24px);box-sizing:border-box;box-shadow:0 14px 42px rgba(6,6,20,.22)}
  .gc-com{bottom:calc(14px + env(safe-area-inset-bottom,0px))}
}


.gc-lightbox .gc-photo{position:relative;overflow:hidden}
/* Um único quadro dimensionado antes da abertura conserva a largura/altura
   durante loading, erro e troca para o arquivo original. */
.gc-lightbox .gc-photo.gc-photo-stable{flex:none;box-sizing:border-box}
.gc-lightbox .gc-photo.gc-photo-stable.pending,.gc-lightbox .gc-photo.gc-photo-stable.failed{width:auto;height:auto}
.gc-lightbox .gc-photo.gc-photo-stable>img{
  position:absolute;inset:0;width:100%;height:100%;
  max-width:none;max-height:none;object-fit:contain;
}
.gc-lightbox .gc-photo .gc-photo-progress-preview{position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none;object-fit:contain;opacity:1;image-rendering:auto}
.gc-lightbox .gc-photo .gc-photo-original-pending{position:absolute;inset:0;opacity:0;pointer-events:none}
.gc-lightbox .gc-photo-loading-a11y{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.gc-lightbox .gc-photo-error button{margin-left:8px;padding:6px 9px;border:1px solid #ffffff55;border-radius:6px;background:#262632;color:#fff;cursor:pointer;white-space:nowrap}
.gc-lightbox .gc-photo-error{position:absolute;left:10px;right:10px;bottom:10px;z-index:5;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:14px;border-radius:12px;background:rgba(14,14,26,.79);text-align:center;color:#fff;font-size:12px;line-height:1.5}
.gc-more-photos-sentinel{height:1px;width:100%;pointer-events:none}
.gc-lightbox .gc-photo.gc-photo-stable>img{transform-origin:center center;image-rendering:auto;transition:none}
html body .gc-page .gc-lightbox{overflow:hidden;background:#08080b!important}
.gc-lightbox .gc-photo.gc-photo-stable.zoomed{overflow:visible;border-radius:0;background:transparent;box-shadow:none}
.gc-lightbox .gc-photo.gc-photo-stable.zoomed>img{border-radius:0;max-width:none;max-height:none}
.gc-lightbox .gc-photo.gc-photo-stable:not(.zoomed){overflow:hidden}
.gc-lightbox .gc-photo.gc-photo-stable>img{backface-visibility:visible}
.gc-lightbox .gc-photo-progress-preview{animation:none!important;transition:none!important}

.gc-lightbox .gc-lightbox-download.is-baixando{background:rgba(255,255,255,.13);cursor:progress}
.gc-lightbox .gc-lightbox-download.is-iniciado{background:rgba(116,199,162,.15);border-color:rgba(156,221,195,.36)}
.gc-lightbox .gc-lightbox-download.is-erro{border-color:rgba(255,185,185,.55)}
.gc-download-spinner{display:block;width:17px;height:17px;border:2px solid rgba(255,255,255,.25);border-top-color:#fff;border-radius:50%;animation:gc-download-spin .9s linear infinite}
.gc-download-confirm{display:grid;place-items:center;animation:gc-download-confirm .24s ease-out}
.gc-download-error-icon{font-size:17px;font-weight:800;line-height:1}
@keyframes gc-download-spin{to{transform:rotate(360deg)}}
@keyframes gc-download-confirm{from{opacity:.35;transform:scale(.72)}to{opacity:1;transform:scale(1)}}
.gc-lightbox .gc-swipe-hint{display:none}
@media(max-width:820px){
 .gc-lightbox,.gc-lightbox .gc-photo,.gc-lightbox .gc-photo img{touch-action:none}
 .gc-lightbox .gc-nav{display:none!important}
 .gc-lightbox .gc-close,.gc-lightbox .gc-lightbox-download{
  top:calc(12px + env(safe-area-inset-top,0px))!important;
  width:38px!important;height:38px!important;min-width:38px!important;min-height:38px!important;max-width:38px!important;max-height:38px!important;aspect-ratio:1/1!important;flex:0 0 38px;
  border-radius:11px!important;padding:0!important;
 }
 .gc-lightbox .gc-close{right:12px!important}
 .gc-lightbox .gc-lightbox-download{right:58px!important}
 .gc-lightbox .gc-close svg,.gc-lightbox .gc-lightbox-download svg{width:17px;height:17px}
 .gc-lightbox .gc-swipe-hint{
  display:block;position:absolute;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));
  transform:translateX(-50%);z-index:7;max-width:calc(100vw - 32px);
  color:rgba(255,255,255,.7);font-size:11px;font-weight:500;letter-spacing:.015em;
  line-height:1.4;white-space:nowrap;text-align:center;pointer-events:none;
 }
 .gc-lightbox.has-comments .gc-swipe-hint{bottom:calc(83px + env(safe-area-inset-bottom,0px))}
}
@media(max-width:360px){
 .gc-lightbox-meta{left:10px}
 .gc-lightbox-eyebrow{font-size:10px}
 .gc-lightbox .gc-close,.gc-lightbox .gc-lightbox-download{width:35px!important;height:35px!important;min-width:35px!important;min-height:35px!important;max-width:35px!important;max-height:35px!important;aspect-ratio:1/1!important;flex:0 0 35px}
 .gc-lightbox .gc-close{right:9px!important}
 .gc-lightbox .gc-lightbox-download{right:51px!important}
}
@media(prefers-reduced-motion:reduce){.gc-lightbox .gc-photo.gc-photo-stable>img{transition:none}.gc-download-spinner,.gc-download-confirm{animation:none}}



.gc-guide-pricing{margin:0;padding:8px clamp(10px,2vw,30px);color:var(--ft-text-secondary);font-size:12px;line-height:1.45}
.gc-page:has(dialog) footer{padding-bottom:116px}

/* Exact dimensions avoid the oval caused by inherited button min-height on mobile. */
.gc-select{width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;max-width:44px!important;max-height:44px!important;aspect-ratio:1/1;flex:0 0 44px;border-radius:50%!important;box-sizing:border-box;display:grid;place-items:center;padding:0;border:2px solid rgba(255,255,255,.77);background:rgba(15,17,33,.62);color:#fff;box-shadow:0 2px 12px rgba(10,10,29,.32),inset 0 0 0 1px rgba(255,255,255,.10);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);transition:background .18s,border-color .18s,box-shadow .18s,transform .18s}
.gc-select:hover{background:rgba(25,27,49,.82);border-color:#fff}
.gc-select.on,.gc-select.on:hover{background:linear-gradient(140deg,#258ffb,#5e38ef);border-color:#fff;box-shadow:0 0 0 3px rgba(88,95,243,.25),0 3px 14px rgba(10,10,29,.34)}
.gc-select:active{transform:scale(.95)}
.gc-select svg{display:block;width:19px;height:19px}
`;