"use client";
import { notify } from "../../../components/PanelKit";
import { isProof } from "../../../../lib/delivery-state";
import { extrasWarning } from "../../../../lib/extras-availability";
import { formatPricingAmount } from "../../../../lib/pricing-markets";

import ExtrasPlanNotice, { isFreePlan } from "../../../components/ExtrasPlanNotice";

import {PanelLoading} from "../../../components/PanelKit";
import { photoLabel } from "../../presentation";
import { rawName } from "../../../../lib/raw-preview";
import { Metric, Metrics, PanelButton, StatusPill } from "../../../components/PanelKit";
import { planAccess } from "../../../../lib/plan-benefits";
import { planoFotura } from "../../../../lib/billing-plans";
import {readAppearance,defaults} from "../../../../lib/gallery-appearance";
import {GalleryDesigner} from "../../../components/GalleryDesigner";
import { readEvent } from "../../../../lib/project-event";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { readWatermark, encodeWatermark, watermarkOpacity, watermarkDefault, type WatermarkStyle } from "../../../../lib/gallery-watermark-config";
import { useParams, useRouter } from "next/navigation";
import MenuFotografo from "../../../MenuFotografo";
import FolderSettingsDrawer from "../../../components/FolderSettingsDrawer";
import FoturaDrawer from "../../../components/FoturaDrawer";
import ModalSelecao from "../../../components/ModalSelecao";
import ProjectShareCenter from "../../ProjectShareCenter";
import ProjectPhotoManager from "../../ProjectPhotoManager";
import ProjectCinematicSettings from "../../ProjectCinematicSettings";
import { versionProjectShareUrl } from "../../../../lib/project-share-url";
import ProjectSocialCropEditor from "../../ProjectSocialCropEditor";
import { DEFAULT_SOCIAL_CROP, readSocialCrop, type SocialCrop } from "../../../../lib/project-social-crop";
import { lerAbertura, type ConfigAbertura } from "../../../../lib/cinematic-intro";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { ArrowLeftIcon, CloseIcon, DragHandleIcon, ImageIcon, MoreIcon, PlusIcon, GridIcon, FolderIcon, CheckIcon, DownloadIcon, SettingsIcon, ActivityIcon, EyeIcon, CopyIcon, ShareIcon, ShoppingBagIcon, SparklesIcon, PencilIcon, TrashIcon, ArrowUpIcon, ArrowDownIcon } from "../../../components/FoturaIcons";
import "../../project-workspace-refined.css";
import "../../project-info-section.css";
import { createClient } from "../../../../lib/supabase-client";
import { type ModeloProjeto } from "../../../../lib/project-templates";
import { registrarEventoProduto } from "../../../../lib/product-analytics";

type Cliente={id:string;nome:string;email:string|null;telefone:string|null;avatarUrl?:string|null};
type Selecao={galeria:string;fotos:string[];finalizada:boolean;comentarios:Record<string,string>;atualizado_em:string|null};
function resumoEscolhas(selecao:Selecao|null){
 const fotos=selecao?.fotos.length??0;
 const comentarios=Object.values(selecao?.comentarios??{}).filter(v=>v?.trim()).length;
 return `${fotos} ${fotos===1?"escolhida":"escolhidas"} · ${comentarios} ${comentarios===1?"comentário":"comentários"}`;
}
type Pasta={envioInterrompido?:boolean;id:string;slug:string;titulo:string;capa:string|null;capaUrl:string|null;ordem:number;visivel:boolean;etapa:string;prova:boolean;criado_em:string;entrega_publicada_em:string|null;qtd:number;publicRef:string;selecao:Selecao|null};
type Venda={id:string;galeria:string;qtd_extras:number;valor_total_centavos:number;moeda:string;status:string;criado_em:string;pago_em:string|null};
type Evento={id:number;evento:string;entidade_id:string;detalhes:Record<string,unknown>|null;criado_em:string;sessao_id:string|null};
type Preset={id:string;nome:string;config:Record<string,unknown>;criado_em:string;atualizado_em:string};
type Projeto={convite_email?:string|null;convite_enviado_em?:string|null;
 capaPreservada?:boolean;
 heroPreview?:{studio:string;variant:"minimal"|"premium"|"tech"|null;color:string;photo:boolean};
 id:string;user_id:string;cliente_id:string|null;nome:string;descricao:string|null;slug:string;modelo:ModeloProjeto|null;capa_galeria_id:string|null;capa_arquivo:string|null;reservaUrl?:string|null;capaUrl:string|null;
 prova:boolean;limite:number;prazo:string|null;link_ate:string|null;tem_senha:boolean;venda_extras_ativa:boolean;preco_foto_extra_centavos:number|null;
 download_ativo:boolean;download_individual:boolean;download_completo:boolean;download_tamanho:"original"|"web";download_pin_configurado:boolean;
 watermark_ativo:boolean;watermark_texto:string|null;watermark_opacidade:number;assistente_ativo:boolean;abertura_config?:unknown;og_capa_autorizada:boolean;ogCapaUrl?:string|null;shareVersion?:string;criado_em:string;atualizado_em:string;publicRef:string;
};
type Comercial={planoComVendas?:boolean;envioEmail:boolean;planoCodigo:string;assinaturaAtiva:boolean;pixConfigurado:boolean;precoPadrao?:number|null;vendaFotosDisponivel:boolean};
type Dados={projeto:Projeto;cliente:Cliente|null;clientes:Cliente[];pastas:Pasta[];vendas:Venda[];eventos:Evento[];presets:Preset[];comercial:Comercial};
type Aba="resumo"|"atividade"|"vendas";
type ConfigSecao="projeto"|"abertura"|"selecao"|"vendas"|"avancado";
type CapaFoto={nome:string;url:string};

const EVENTOS:Record<string,string>={
 public_gallery_view:"Cliente abriu uma galeria",
 selection_started:"Cliente iniciou uma seleção",
 gallery_comment_added:"Cliente deixou um comentário",
 selection_reopened:"Seleção reaberta",
 selection_finalized:"Seleção finalizada",
 gallery_download_single:"Foto baixada",
 gallery_download_all:"Download de uma galeria",
 gallery_assist_opened:"Guia aberto",
 gallery_shared:"Projeto compartilhado",
 delivery_published:"Entrega publicada",
 extra_sale_payment_confirmed:"Pagamento de fotos extras confirmado",
};

const STATUS_VENDA:Record<string,string>={pago:"Pago",aguardando_pix:"Aguardando PIX",pendente:"Pendente",recusado:"Recusado",expirado:"Expirado",cancelado:"Cancelado",falhou:"Falhou"};
function statusVenda(status:string){return STATUS_VENDA[status]||"Status desconhecido"}
function dinheiro(centavos:number,moeda="brl"){return formatPricingAmount(centavos||0,String(moeda||"brl").toUpperCase())}
function data(valor:string|null|undefined){if(!valor)return"—";const d=new Date(valor);if(Number.isNaN(d.getTime()))return"—";const opcoes:Intl.DateTimeFormatOptions={day:"2-digit",month:"short"};if(d.getFullYear()!==new Date().getFullYear())opcoes.year="numeric";return new Intl.DateTimeFormat("pt-BR",opcoes).format(d)}
function dataPrazo(valor:string|null|undefined){if(!valor)return"—";const d=new Date(valor.length===10?valor+"T23:59:59":valor);return Number.isNaN(d.getTime())?"—":new Intl.DateTimeFormat("pt-BR",{dateStyle:"medium",timeStyle:"short"}).format(d)}
function baixarArquivo(nome:string,conteudo:string,tipo="text/plain;charset=utf-8"){const blob=new Blob([conteudo],{type:tipo}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=nome;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)}

export default function ProjetoWorkspacePage(){
 const id=useParams().id as string,router=useRouter(),supabase=useMemo(()=>createClient(),[]);
 const[dados,setDados]=useState<Dados|null>(null),[carregando,setCarregando]=useState(true),[erro,setErro]=useState(""),[aba,setAba]=useState<Aba>("resumo"),[origem,setOrigem]=useState("");
 const[compartilharAberto,setCompartilharAberto]=useState(false),[gerenciadorPasta,setGerenciadorPasta]=useState<string|null>(null); 
 const[menuProjetoAberto,setMenuProjetoAberto]=useState(false),[menuPastaAberta,setMenuPastaAberta]=useState<string|null>(null);
 const[configSecao,setConfigSecao]=useState<ConfigSecao>("projeto");
 const[configuracoesAbertas,setConfiguracoesAbertas]=useState(false);
 const[modalPasta,setModalPasta]=useState(false),[nomePasta,setNomePasta]=useState(""),[criandoPasta,setCriandoPasta]=useState(false),[selecaoModal,setSelecaoModal]=useState<string|null>(null);
 const[pastaDetalhes,setPastaDetalhes]=useState<string|null>(null);
 const[editandoPasta,setEditandoPasta]=useState<string|null>(null),[nomePastaEdicao,setNomePastaEdicao]=useState(""),[salvandoPasta,setSalvandoPasta]=useState<string|null>(null),[excluirPasta,setExcluirPasta]=useState<Pasta|null>(null),[excluindoPasta,setExcluindoPasta]=useState(false),[reordenandoPastas,setReordenandoPastas]=useState(false),[arrastandoPasta,setArrastandoPasta]=useState<string|null>(null),[pastaArrastavel,setPastaArrastavel]=useState<string|null>(null);
 const[capaIndividual,setCapaIndividual]=useState(false);
 const[confirmarRemocao,setConfirmarRemocao]=useState(false);
 const[modalCapa,setModalCapa]=useState(false),[pastaCapa,setPastaCapa]=useState(""),[fotosCapa,setFotosCapa]=useState<CapaFoto[]>([]),[carregandoCapa,setCarregandoCapa]=useState(false),[salvandoCapa,setSalvandoCapa]=useState(false);
 const [discard,setDiscard]=useState<"initial"|"warning"|"confirmed">("initial");
 const[modalExcluirProjeto,setModalExcluirProjeto]=useState(false),[confirmacaoProjeto,setConfirmacaoProjeto]=useState(""),[excluindoProjeto,setExcluindoProjeto]=useState(false),[erroExclusaoProjeto,setErroExclusaoProjeto]=useState("");
 const[salvando,setSalvando]=useState(false);
 const[videoOcupado,setVideoOcupado]=useState(false);
 const[nome,setNome]=useState(""),[descricao,setDescricao]=useState(""),[clienteId,setClienteId]=useState(""),[prova,setProva]=useState(true),[limite,setLimite]=useState("0"),[prazo,setPrazo]=useState(""),[linkAte,setLinkAte]=useState("");
 const[senha,setSenha]=useState(""),[vendaExtras,setVendaExtras]=useState(false),[precoExtra,setPrecoExtra]=useState("");
 const [editarSenha,setEditarSenha]=useState(false);
 const[assistenteAtivo,setAssistenteAtivo]=useState(true);
 const[watermarkAtivo,setWatermarkAtivo]=useState(false),[watermark,setWatermark]=useState<WatermarkStyle>(watermarkDefault),[watermarkOpacidade,setWatermarkOpacidade]=useState(22);
 const[abertura,setAbertura]=useState<ConfigAbertura>(()=>lerAbertura(null));
 const[ogCapaAutorizada,setOgCapaAutorizada]=useState(false);
 const[appearance,setAppearance]=useState(defaults);
 const[evento,setEvento]=useState(()=>readEvent(null));
 const[socialCrop,setSocialCrop]=useState<SocialCrop>(()=>({...DEFAULT_SOCIAL_CROP}));
 const downloadEdits=useRef({individual:false,zip:false});
 const [individual,setIndividual]=useState(false),[zip,setZip]=useState(false);
 const[ogUrl,setOgUrl]=useState<string|null>(null);
 const[capaSocial,setCapaSocial]=useState(false);

 const [reabrir,setReabrir]=useState<Pasta|null>(null);
 const [reabrindo,setReabrindo]=useState(false);
 async function confirmarReabertura(){
   if(!reabrir?.selecao || reabrindo)return;
   setReabrindo(true);
   try{
     const access=await token();
     if(!access){router.replace("/login");return}
     const r=await fetch("/api/galeria/entrega",{
       method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},
       body:JSON.stringify({acao:"reabrir",galeria:reabrir.id,revisao:reabrir.selecao.atualizado_em})
     });
     const result=await r.json();
     if(!r.ok || !result.ok){notify(result.error||"Não foi possível reabrir a seleção.","error");return}
     notify("Seleção reaberta. As escolhas e os comentários foram mantidos.");
     await carregar();
   }catch{notify("Atualize o projeto para conferir o estado da seleção.","error")}
   finally{setReabrindo(false);setReabrir(null)}
 }
 async function token(){const{data}=await supabase.auth.getSession();return data.session?.access_token||""}
 function aplicarForm(p:Projeto,padrao=dados?.comercial.precoPadrao){
  downloadEdits.current={individual:false,zip:false};
  setIndividual(p.download_ativo&&p.download_individual);setZip(p.download_ativo&&p.download_completo);setNome(p.nome);setDescricao(p.descricao||"");setClienteId(p.cliente_id||"");setProva(p.prova);setLimite(String(p.limite||0));setPrazo(p.prazo||"");setLinkAte(p.link_ate||"");
  setVendaExtras(p.venda_extras_ativa);const valor=p.preco_foto_extra_centavos??padrao;setPrecoExtra(valor?(valor/100).toFixed(2).replace(".",","):"");
  setSenha("");setEditarSenha(false);
  setWatermarkAtivo(Boolean(p.watermark_ativo));setWatermark(readWatermark(p.watermark_texto));setWatermarkOpacidade(watermarkOpacity(p.watermark_opacidade));
  setAssistenteAtivo(p.assistente_ativo);setAppearance(readAppearance(p.abertura_config));setEvento(readEvent(p.abertura_config));setAbertura(lerAbertura(p.abertura_config));setOgCapaAutorizada(Boolean(p.og_capa_autorizada));setSocialCrop(readSocialCrop(p.abertura_config));setOgUrl(p.ogCapaUrl??null);
 }
 async function carregar(){
  setCarregando(true);setErro("");
  const access=await token();if(!access){router.replace("/login");return}
  const r=await fetch(`/api/projeto/workspace?projeto=${encodeURIComponent(id)}`,{headers:{Authorization:`Bearer ${access}`},cache:"no-store"});
  const d=await r.json().catch(()=>({}));
  if(!r.ok){setErro(d.error||"Não foi possível abrir o projeto.");setCarregando(false);return}
  const recebido=d as Dados;const w={...recebido,comercial:recebido.comercial??{envioEmail:false,planoCodigo:"sem_plano",assinaturaAtiva:false,pixConfigurado:false,vendaFotosDisponivel:false}};setDados(w);aplicarForm(w.projeto,w.comercial.precoPadrao);setOrigem(window.location.origin);setCarregando(false);
 }
 useEffect(()=>{void carregar()},[id]);
 const acompanhar=dados?.projeto.id===id&&dados.projeto.prova&&!carregando;
 useEffect(()=>{
   if(!acompanhar)return;
   const controller=new AbortController();
   let ocupado=false;
   async function sincronizar(){
     if(ocupado||document.hidden||controller.signal.aborted)return;
     ocupado=true;
     try{
       const access=await token();
       if(!access)return;
       const r=await fetch("/api/projeto/workspace?resumoSelecao=1&projeto="+encodeURIComponent(id),{
         headers:{Authorization:"Bearer "+access},cache:"no-store",signal:controller.signal
       });
       if(!r.ok)return;
       const {pastas}=await r.json() as {pastas:Pick<Pasta,"id"|"etapa"|"entrega_publicada_em"|"selecao">[]};
       if(controller.signal.aborted)return;
       const porId=new Map(pastas.map(x=>[x.id,x]));
       setDados(prev=>{
         if(!prev||prev.projeto.id!==id)return prev;
         let mudou=false;
         const novas=prev.pastas.map(g=>{
           const nova=porId.get(g.id);
           if(!nova||g.etapa===nova.etapa&&g.entrega_publicada_em===nova.entrega_publicada_em&&g.selecao?.atualizado_em===nova.selecao?.atualizado_em&&g.selecao?.finalizada===nova.selecao?.finalizada)return g;
           mudou=true;
           return {...g,...nova};
         });
         return mudou?{...prev,pastas:novas}:prev;
       });
     }catch{/* Preserve a última leitura em caso de desconexão. */}
     finally{ocupado=false}
   }
   const timer=window.setInterval(sincronizar,20000);
   window.addEventListener("focus",sincronizar);
   window.addEventListener("pageshow",sincronizar);
   document.addEventListener("visibilitychange",sincronizar);
   return ()=>{controller.abort();window.clearInterval(timer);window.removeEventListener("focus",sincronizar);window.removeEventListener("pageshow",sincronizar);document.removeEventListener("visibilitychange",sincronizar)};
 },[acompanhar,id]);
 useEffect(()=>{
   const valor=new URLSearchParams(window.location.search).get("aba");
   if(valor==="configuracoes")setConfiguracoesAbertas(true);
   setAba(valor==="atividade"||valor==="vendas"?valor:"resumo");
 },[id]);
 function trocarAba(nova:Aba){
   setAba(nova);setMenuProjetoAberto(false);
   const url=new URL(window.location.href);
   if(nova==="resumo")url.searchParams.delete("aba");else url.searchParams.set("aba",nova);
   window.history.replaceState(window.history.state,"",url);
   window.scrollTo({top:0});
 }
 useEffect(()=>{
   if(!dados||carregando)return;
   const valor=new URLSearchParams(window.location.search).get("aba");
   if(valor==="selecao"||valor==="entrega"||valor==="pastas")
     document.getElementById(dados.projeto.prova&&valor!=="pastas"?"pw-"+valor:"pw-gallery-section")?.scrollIntoView();
 },[id,carregando]);
 useEffect(()=>{
  function fecharMenus(event:PointerEvent){
   const alvo=event.target;
   if(alvo instanceof Element&&alvo.closest(".pw-overflow-wrap"))return;
   setMenuProjetoAberto(false);setMenuPastaAberta(null);
  }
  function teclado(event:KeyboardEvent){if(event.key==="Escape"){setMenuProjetoAberto(false);setMenuPastaAberta(null)}}
  document.addEventListener("pointerdown",fecharMenus);window.addEventListener("keydown",teclado);
  return()=>{document.removeEventListener("pointerdown",fecharMenus);window.removeEventListener("keydown",teclado)}
 },[]);

 async function post(body:Record<string,unknown>){
  const access=await token();if(!access)throw new Error("Sua sessão expirou.");
  const r=await fetch("/api/projeto/workspace",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${access}`},body:JSON.stringify(body)});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||"Não foi possível concluir a ação."),{code:d.code});return d;
 }

 async function criarPasta(event:FormEvent){
  event.preventDefault();if(!nomePasta.trim()||criandoPasta)return;setCriandoPasta(true);
  try{
   const d=await post({acao:"criar_pasta",projetoId:id,nome:nomePasta.trim()}) as {pasta:{id:string}};
   registrarEventoProduto("gallery_created",{token:await token(),entidade:"galeria",entidadeId:d.pasta.id,detalhes:{modo:"nova"}});
   setModalPasta(false);setNomePasta("");router.push(`/upload?galeria=${d.pasta.id}&projeto=${id}`);
  }catch(e){notify(e instanceof Error?e.message:"Não foi possível criar a galeria.","error")}finally{setCriandoPasta(false)}
 }

 function abrirDetalhesPasta(pasta:Pasta){setMenuPastaAberta(null);setPastaDetalhes(pasta.id)}
 function iniciarRenomearPasta(pasta:Pasta){
  setEditandoPasta(pasta.id);setNomePastaEdicao(pasta.titulo);
 }
 async function salvarNomePasta(pasta:Pasta){
  const novoNome=nomePastaEdicao.trim();if(!novoNome||salvandoPasta)return;
  if(novoNome===pasta.titulo){setEditandoPasta(null);return}
  setSalvandoPasta(pasta.id);
  try{
   await post({acao:"atualizar_pasta",projetoId:id,pastaId:pasta.id,nome:novoNome});
   setDados(atual=>atual?{...atual,pastas:atual.pastas.map(x=>x.id===pasta.id?{...x,titulo:novoNome}:x)}:atual);
   setEditandoPasta(null);setNomePastaEdicao("");notify("Nome da galeria atualizado.");
  }catch(e){notify(e instanceof Error?e.message:"Não foi possível renomear a galeria.","error")}
  finally{setSalvandoPasta(null)}
 }
 function rotuloAcaoPasta(pasta:Pasta){
  if(pasta.etapa==="entrega")return"Revisar entrega";
  if(pasta.etapa==="preparando_entrega")return"Continuar entrega";
  if(pasta.selecao?.finalizada||(!dados?.projeto.prova&&pasta.qtd>0))return"Preparar entrega";
  return pasta.qtd>0?"+ Adicionar mais fotos":"Enviar fotos";
 }
 function abrirAcaoPasta(pasta:Pasta){
  if(pasta.etapa==="entrega"||pasta.etapa==="preparando_entrega"||pasta.selecao?.finalizada||(!dados?.projeto.prova&&pasta.qtd>0))router.push(`/dashboard/entrega/${pasta.id}`);
  else router.push(`/upload?galeria=${pasta.id}&projeto=${id}`);
 }
 async function alternarVisibilidadePasta(pasta:Pasta){
  if(salvandoPasta||reordenandoPastas)return;setSalvandoPasta(pasta.id);
  const proximo=!pasta.visivel;
  try{
   await post({acao:"atualizar_pasta",projetoId:id,pastaId:pasta.id,visivel:proximo});
   setDados(atual=>atual?{...atual,pastas:atual.pastas.map(x=>x.id===pasta.id?{...x,visivel:proximo}:x)}:atual);
   notify(proximo?"Galeria publicada no projeto do cliente.":"Galeria ocultada do projeto do cliente.");
  }catch(e){notify(e instanceof Error?e.message:"Não foi possível alterar a visibilidade.","error")}
  finally{setSalvandoPasta(null)}
 }
 async function salvarOrdemPastas(novas:Pasta[]){
  if(!dados||reordenandoPastas)return;
  const anterior=dados.pastas;
  const ordenadas=novas.map((x,i)=>({...x,ordem:i}));
  setDados({...dados,pastas:ordenadas});setReordenandoPastas(true);
  try{
   await post({acao:"reordenar_pastas",projetoId:id,pastas:ordenadas.map(x=>x.id)});
   notify("Ordem das galerias atualizada.");
  }catch(e){
   setDados(atual=>atual?{...atual,pastas:anterior}:atual);
   notify(e instanceof Error?e.message:"Não foi possível reordenar as galerias.","error");
  }finally{setReordenandoPastas(false);setArrastandoPasta(null)}
 }
 function moverPasta(indice:number,direcao:-1|1){
  if(!dados||reordenandoPastas)return;const destino=indice+direcao;if(destino<0||destino>=dados.pastas.length)return;
  const novas=[...dados.pastas];const[item]=novas.splice(indice,1);novas.splice(destino,0,item);void salvarOrdemPastas(novas);
 }
 function soltarPasta(destinoId:string){
  if(!dados||!arrastandoPasta||arrastandoPasta===destinoId||reordenandoPastas){setArrastandoPasta(null);return}
  const origem=dados.pastas.findIndex(x=>x.id===arrastandoPasta),destino=dados.pastas.findIndex(x=>x.id===destinoId);
  if(origem<0||destino<0){setArrastandoPasta(null);return}
  const novas=[...dados.pastas];const[item]=novas.splice(origem,1);novas.splice(destino,0,item);void salvarOrdemPastas(novas);
 }
 async function confirmarExclusaoPasta(){
  if(!excluirPasta||excluindoPasta)return;setExcluindoPasta(true);
  try{
   const access=await token();if(!access)throw new Error("Sua sessão expirou.");
   const r=await fetch("/api/galeria/excluir",{method:"DELETE",headers:{"Content-Type":"application/json",Authorization:`Bearer ${access}`},body:JSON.stringify({galeria:excluirPasta.id})});
   const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Não foi possível excluir a galeria.");
   setExcluirPasta(null);setEditandoPasta(null);
   notify(d.aviso||"Galeria e suas fotos foram excluídas.",d.aviso?"warning":"success");
   await carregar();
  }catch(e){notify(e instanceof Error?e.message:"Não foi possível excluir a galeria.","error")}
  finally{setExcluindoPasta(false)}
 }

 async function confirmarExclusaoProjeto(){
  if(!dados||excluindoProjeto||discard==="warning"||confirmacaoProjeto.trim()!==dados.projeto.nome)return;
  setExcluindoProjeto(true);setErroExclusaoProjeto("");
  try{
   const d=await post({acao:"excluir_projeto",projetoId:id,confirmacao:confirmacaoProjeto.trim(),descartarEnvios:discard==="confirmed"}) as {ok?:boolean;limpezaPendente?:boolean;aviso?:string};
   setModalExcluirProjeto(false);setConfirmacaoProjeto("");setErroExclusaoProjeto("");
   router.replace("/dashboard/projetos");
   router.refresh();
   if(d.limpezaPendente&&d.aviso)console.warn(d.aviso);
  }catch(e){
   const mensagem=e instanceof Error?e.message:"Não foi possível excluir o projeto.";
   setDiscard(e instanceof Error && "code" in e && e.code==="CONFIRM_UPLOAD_DISCARD"?"warning":"initial");
   notify(mensagem,"error");setErroExclusaoProjeto(mensagem);
   // Mantém a confirmação aberta, sem apagar o nome digitado, para permitir nova tentativa.
  }finally{setExcluindoProjeto(false)}
 }

 function abrirConfiguracoes(){setSenha("");setEditarSenha(false);setConfigSecao("projeto");setMenuProjetoAberto(false);setConfiguracoesAbertas(true)}
 function fecharConfiguracoes(){if(!salvando&&!videoOcupado&&!modalCapa&&!modalExcluirProjeto)setConfiguracoesAbertas(false)}

 async function salvarConfiguracoes(){
  if(!dados||salvando||videoOcupado)return;setSalvando(true);
  try{
   const access=await token();if(!access)throw new Error("Sua sessão expirou.");
   const preco=vendaExtras?Math.round(Number(precoExtra.replace(",","."))*100):null;
   if(vendaExtras&&dados.comercial.vendaFotosDisponivel&&(!/^\d+([.,]\d{1,2})?$/.test(precoExtra)||!preco||preco<100||preco>2147483647||!(Number(limite)>0)))throw Error("Defina um limite de fotos e um preço mínimo de R$ 1,00 por extra.");
   const body:Record<string,unknown>={
    ...((individual!==Boolean(dados.projeto.download_ativo&&dados.projeto.download_individual)||zip!==Boolean(dados.projeto.download_ativo&&dados.projeto.download_completo))
      ?{downloadAtivo:individual||zip,downloadIndividual:individual,downloadCompleto:zip,
        editarIndividual:downloadEdits.current.individual&&individual!==Boolean(dados.projeto.download_ativo&&dados.projeto.download_individual),
        editarZip:downloadEdits.current.zip&&zip!==Boolean(dados.projeto.download_ativo&&dados.projeto.download_completo)}:{}),
    projeto:id,nome:nome.trim(),descricao:descricao.trim()||null,clienteId:clienteId||null,prova,limite:Math.max(0,parseInt(limite||"0",10)||0),prazo:prazo||null,linkAte:linkAte||null,
    ...(dados.comercial.vendaFotosDisponivel?{vendaExtrasAtiva:vendaExtras,precoFotoExtraCentavos:preco}:{}),assistenteAtivo,abertura,evento,appearance,ogCapaAutorizada,socialCrop,watermarkAtivo,watermarkTexto:encodeWatermark(watermark),watermarkOpacidade
   };
   if(editarSenha&&senha.trim())body.senha=senha.trim();
   if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(evento.tipo.trim())){
     setConfigSecao("projeto");
     throw new Error("Confira o tipo do evento. O navegador pode ter preenchido seu e-mail.");
   }

   const r=await fetch("/api/projeto/workspace",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:`Bearer ${access}`},body:JSON.stringify(body)});
   const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Não foi possível salvar.");
   setSenha("");setEditarSenha(false);setConfiguracoesAbertas(false);setAba("resumo");
   const url=new URL(window.location.href);
   if(url.searchParams.has("aba")){
     url.searchParams.delete("aba");
     window.history.replaceState(window.history.state,"",url);
   }
   notify("Configurações do projeto atualizadas.");
   const projeto={...dados.projeto,...d.alteracoes,ogCapaUrl:socialCrop.foto?ogUrl:null};
   setDados(prev=>prev?{...prev,projeto,cliente:dados.clientes.find(c=>c.id===projeto.cliente_id)??null,
     pastas:prev.pastas.map(g=>g.etapa==="entrega"||g.entrega_publicada_em?g:{...g,prova:projeto.prova})}:prev);
   aplicarForm(projeto);
   window.scrollTo({top:0});
  }catch(e){notify(e instanceof Error?e.message:"Não foi possível salvar.","error")}finally{setSalvando(false)}
 }

 async function removerSenha(){
  if(salvando)return;setSalvando(true);
  try{const access=await token();const r=await fetch("/api/projeto/workspace",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:`Bearer ${access}`},body:JSON.stringify({projeto:id,removerSenha:true})});if(!r.ok)throw new Error();setEditarSenha(false);setSenha("");notify("Senha removida do projeto.");await carregar()}catch{notify("Não foi possível remover a senha.","error")}finally{setSalvando(false)}
 }





 async function abrirCapa(pastaId?:string,individual=false,social=false){
  setCapaIndividual(individual);setCapaSocial(social);
  if(!dados?.pastas.length){notify("Adicione uma galeria com fotos antes de escolher a capa.","warning");return}
  const pid=social?(dados.pastas.find(x=>x.id===socialCrop.foto?.pastaId&&x.visivel)?.id||dados.pastas.find(x=>x.visivel)?.id):pastaId||dados.projeto.capa_galeria_id||dados.pastas[0].id;if(!pid)return;setPastaCapa(pid);setModalCapa(true);await carregarFotosCapa(pid);
 }
 async function carregarFotosCapa(pid:string){
  setPastaCapa(pid);setFotosCapa([]);setCarregandoCapa(true);
  try{const access=await token();const r=await fetch(`/api/projeto/workspace?projeto=${encodeURIComponent(id)}&capaPasta=${encodeURIComponent(pid)}`,{headers:{Authorization:`Bearer ${access}`},cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error);setFotosCapa((d.fotos??[]) as CapaFoto[])}catch(e){notify(e instanceof Error?e.message:"Não foi possível carregar as fotos.","error")}finally{setCarregandoCapa(false)}
 }
 async function definirCapa(foto:CapaFoto){
  if(capaSocial){setSocialCrop({...DEFAULT_SOCIAL_CROP,foto:{pastaId:pastaCapa,arquivo:foto.nome}});setOgUrl(foto.url);setModalCapa(false);return;}
  if(salvandoCapa)return;setSalvandoCapa(true);
  try{const access=await token();const r=await fetch("/api/projeto/workspace",{method:capaIndividual?"POST":"PATCH",headers:{"Content-Type":"application/json",Authorization:`Bearer ${access}`},body:JSON.stringify(capaIndividual?{acao:"atualizar_pasta",projetoId:id,pastaId:pastaCapa,capaArquivo:foto.nome}:{projeto:id,capaPastaId:pastaCapa,capaArquivo:foto.nome})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Não foi possível salvar a capa.");setModalCapa(false);notify(capaIndividual?"Capa da galeria atualizada.":"Capa do projeto atualizada.");await carregar()}catch(e){notify(e instanceof Error?e.message:"Não foi possível salvar a capa.","error")}finally{setSalvandoCapa(false)}
 }

 async function removerCapaPreservada(){
  if(salvandoCapa||!confirmarRemocao)return;
  setSalvandoCapa(true);
  try{
   const access=await token();
   const r=await fetch("/api/projeto/workspace",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+access},body:JSON.stringify({projeto:id,removerCapa:true})});
   if(!r.ok)throw Error("Não foi possível remover a capa. Tente novamente.");
   setConfirmarRemocao(false);await carregar();notify("Capa removida.");
  }catch(e){notify(e instanceof Error?e.message:"Não foi possível remover a capa.","error")}finally{setSalvandoCapa(false)}
 }
 async function removerCapaPasta(){
  if(salvandoCapa)return;setSalvandoCapa(true);
  try{const access=await token();const r=await fetch("/api/projeto/workspace",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${access}`},body:JSON.stringify({acao:"atualizar_pasta",projetoId:id,pastaId:pastaCapa,capaArquivo:null})});const d=await r.json();if(!r.ok)throw new Error(d.error);setModalCapa(false);notify("A galeria voltou a usar a capa do projeto.");await carregar()}catch(e){notify(e instanceof Error?e.message:"Não foi possível remover a capa.","error")}finally{setSalvandoCapa(false)}
 }

 function exportarSelecao(){
  if(!dados)return;
  const linhas=["galeria,arquivo,comentario"];
  for(const p of dados.pastas)for(const nome of p.selecao?.fotos??[])linhas.push(`"${p.titulo.replace(/"/g,'""')}","${(rawName(nome)?.replace(/^[=+@-]/,"'"+'$&')??nome).replace(/"/g,'""')}","${(p.selecao?.comentarios?.[nome]||"").replace(/"/g,'""')}"`);
  baixarArquivo(`${dados.projeto.slug||"projeto"}-selecao.csv`,linhas.join("\n"),"text/csv;charset=utf-8");
 }
 async function copiarSelecao(){
  if(!dados)return;const linhas=dados.pastas.flatMap(p=>(p.selecao?.fotos??[]).map(nome=>rawName(nome)??`${p.titulo}/${nome}`));
  try{await navigator.clipboard.writeText(linhas.join("\n"));notify("Seleção copiada.")}catch{notify("Não foi possível copiar a seleção.","error")}
 }

 async function copiarLinkProjeto(){
  if(!publicUrl)return;
  try{await navigator.clipboard.writeText(publicUrl);notify("Link do projeto copiado.");setMenuProjetoAberto(false)}
  catch{notify("Não foi possível copiar o link.","error")}
 }

 if(carregando)return <div className="pw-page mf-shift" data-studio="work"><MenuFotografo/><style>{css}</style><PanelLoading label="Carregando projeto…"/></div>;
 if(erro||!dados)return <div className="pw-page mf-shift" data-studio="work"><MenuFotografo/><style>{css}</style><div className="pw-state"><div className="pw-state-card" role="alert"><strong>Não foi possível abrir o projeto</strong><span>{erro||"Projeto indisponível."}</span><div><button type="button" onClick={()=>void carregar()}>Tentar novamente</button><button type="button" className="secondary" onClick={()=>router.push("/dashboard/projetos")}>Voltar para Projetos</button></div></div></div></div>;

 const pastaNoPainel=dados.pastas.find(x=>x.id===pastaDetalhes)||null;
 const accessPlan=planAccess(planoFotura(dados.comercial.assinaturaAtiva?dados.comercial.planoCodigo:"gratis").codigo);
 const preservedLogo=Boolean(dados.projeto.watermark_ativo&&readWatermark(dados.projeto.watermark_texto).tipo==="logo");
 const allowLogo=accessPlan.logoMark||preservedLogo;
 function toggleMark(active:boolean){
  if(active&&!allowLogo)setWatermark(current=>({...current,tipo:"texto"}));
  setWatermarkAtivo(active);
 }
 const p=dados.projeto,canonicalUrl=origem?`${origem}/p/${p.publicRef}`:"",publicUrl=versionProjectShareUrl(canonicalUrl,p.shareVersion);
 const galeriaUnica=p.modelo==="ensaio"||p.modelo==="entrega";
 const galeriaPrincipal=galeriaUnica?dados.pastas[0]??null:null;
 const totalFotos=dados.pastas.reduce((s,x)=>s+x.qtd,0),totalSelecionadas=dados.pastas.reduce((s,x)=>s+(x.selecao?.fotos.length??0),0),totalComentarios=dados.pastas.reduce((s,x)=>s+Object.values(x.selecao?.comentarios??{}).filter(v=>v?.trim()).length,0);
 const entregues=dados.pastas.filter(x=>x.etapa==="entrega").length;
 const fotosFinais=dados.pastas.filter(x=>x.etapa==="entrega").reduce((s,x)=>s+x.qtd,0);
 const entregaParcial=p.prova&&entregues>0&&entregues<dados.pastas.length;
 const etapaProjeto=!dados.pastas.length?"Sem galerias"
   :dados.pastas.every(x=>x.etapa==="entrega")?"Entregue"
   :dados.pastas.some(x=>x.etapa==="preparando_entrega")?"Preparando entrega"
   :dados.pastas.some(x=>x.etapa!=="entrega"&&x.selecao?.finalizada)?"Seleção finalizada"
   :p.prova?"Aguardando cliente":"Entrega direta";
 function etapaGaleria(etapa:string){
   return etapa==="entrega"?"Entregue":etapa==="preparando_entrega"?"Preparando entrega":etapa==="selecao_finalizada"?"Seleção finalizada":"Aguardando cliente";
 }
 const vendasPagas=dados.vendas.filter(v=>v.status==="pago"),extras=vendasPagas.reduce((s,v)=>s+v.qtd_extras,0);
 const receitasPorMoeda=new Map<string,number>();for(const v of vendasPagas){const moeda=String(v.moeda||"brl").toLowerCase();receitasPorMoeda.set(moeda,(receitasPorMoeda.get(moeda)||0)+v.valor_total_centavos)}
 const volumePago=receitasPorMoeda.size?[...receitasPorMoeda].map(([moeda,centavos])=>dinheiro(centavos,moeda)).join(" · "):dinheiro(0);
 const avisoExtras=extrasWarning(p.venda_extras_ativa,dados.comercial.planoComVendas ?? dados.comercial.vendaFotosDisponivel,dados.comercial.pixConfigurado,p.preco_foto_extra_centavos,p.limite);
 return <div className="pw-page mf-shift" data-studio="work"><MenuFotografo/><style>{css}</style><main className="pw-shell">
  <header className="pw-head">
    <div className="pw-head-copy">
      <button type="button" className="pw-back" onClick={()=>aba==="resumo"?router.push("/dashboard/projetos"):trocarAba("resumo")}><ArrowLeftIcon size={18}/> {aba==="resumo"?"Voltar aos projetos":"Voltar ao resumo"}</button>

      <h1 title={p.nome}>{p.nome}</h1>
    </div>
    <div className="pw-head-actions">
      <PanelButton primary className="pw-main-action" onClick={()=>window.open(publicUrl,"_blank","noopener,noreferrer")} disabled={!publicUrl||!dados.pastas.length}><EyeIcon size={16}/> Ver como cliente</PanelButton>

      {!galeriaUnica&&<PanelButton className="pw-add-action" onClick={()=>setModalPasta(true)}><PlusIcon size={16}/> Nova galeria</PanelButton>}
      <PanelButton className="pw-share-action" onClick={()=>setCompartilharAberto(true)}><ShareIcon size={16}/> Compartilhar</PanelButton>
      <div className="pw-overflow-wrap">
        <button className={"pw-more pw-more-labeled"+(menuProjetoAberto?" open":"")} aria-label="Outras ações do projeto" aria-haspopup="menu" aria-expanded={menuProjetoAberto} onClick={()=>{setMenuProjetoAberto(v=>!v);setMenuPastaAberta(null)}}><MoreIcon size={18}/><span>Mais</span></button>
        {menuProjetoAberto&&<div className="pw-overflow-menu project" role="menu">
          <button role="menuitem" className={aba==="atividade"?"active":""} aria-current={aba==="atividade"?"page":undefined} onClick={()=>trocarAba("atividade")}><ActivityIcon size={16}/> Atividade</button>
          <button role="menuitem" className={aba==="vendas"?"active":""} aria-current={aba==="vendas"?"page":undefined} onClick={()=>trocarAba("vendas")}><ShoppingBagIcon size={16}/> Vendas</button>
          <button role="menuitem" className={configuracoesAbertas?"active":""} onClick={abrirConfiguracoes}><SettingsIcon size={16}/> Configurações do projeto</button>
          <div className="pw-menu-sep"/>

          <div className="pw-menu-label">ZONA DE PERIGO</div>
          <button role="menuitem" className="pw-menu-danger" onClick={()=>{setMenuProjetoAberto(false);setConfirmacaoProjeto("");setErroExclusaoProjeto("");setDiscard("initial");setModalExcluirProjeto(true)}}><TrashIcon size={16}/> Excluir projeto</button>
        </div>}
      </div>
    </div>
  </header>
  {avisoExtras && <div className="pw-note commercial-warning" role="status">
    <strong>Venda de fotos extras indisponível. </strong>{avisoExtras.reason}{" "}
    {avisoExtras.href ? <a href={avisoExtras.href}>{avisoExtras.action}</a> :
      <button type="button" onClick={()=>{abrirConfiguracoes();setConfigSecao(avisoExtras.section!)}}>{avisoExtras.action}</button>}
  </div>}


  {aba==="resumo"&&<>
    {dados.pastas.filter(g=>g.envioInterrompido).map(g=>
      <div key={g.id} className="pw-notice" role="status">
        <strong>Um envio pode ter sido interrompido{galeriaUnica?".":` em “${g.titulo}”.`}</strong>{" "}
        {g.qtd===0?"Nenhuma foto entrou nesta galeria ainda.":g.qtd===1?"1 foto já entrou nesta galeria.":`${g.qtd} fotos já entraram nesta galeria.`}{" "}
        Selecione apenas as que faltaram para evitar duplicatas.
        <div className="pw-single-actions">
          <PanelButton onClick={()=>router.push(`/upload?galeria=${g.id}&projeto=${id}`)}>
            <PlusIcon size={15}/> Adicionar as fotos que faltaram
          </PanelButton>
        </div>
      </div>)}
    <Metrics>
      <Metric value={dados.pastas.length} label={galeriaUnica?"Galeria principal":"Galerias"}/>
      <Metric value={entregaParcial?fotosFinais:totalFotos} label={!p.prova?"Fotos":entregues&&entregues===dados.pastas.length||entregaParcial?"Fotos finais":dados.pastas.length?"Provas":"Fotos"}/>
      <Metric value={p.prova?totalSelecionadas:entregues} label={p.prova?"Fotos selecionadas":"Galerias entregues"}/>
    </Metrics>

  </>}

  {aba==="resumo"&&!galeriaUnica&&<section id="pw-gallery-section" className="pw-section"><div className="pw-section-head"><div><h2>Galerias do projeto</h2><p>Gerencie fotos, visibilidade e ordem de exibição para o cliente.</p></div><div className="pw-folder-summary"><small><EyeIcon size={14}/>{dados.pastas.filter(x=>x.visivel).length} {dados.pastas.filter(x=>x.visivel).length===1?"galeria publicada":"galerias publicadas"}</small><small className="pw-sort-tip"><DragHandleIcon size={14}/> Arraste para ordenar</small></div></div>{dados.pastas.length?<div className="pw-folder-list">{dados.pastas.map((x,i)=><article className={"pw-folder"+(!x.visivel?" hidden":"")+(arrastandoPasta===x.id?" dragging":"")} key={x.id} draggable={!reordenandoPastas&&editandoPasta!==x.id&&pastaArrastavel===x.id} onDragStart={e=>{setArrastandoPasta(x.id);e.dataTransfer.effectAllowed="move"}} onDragOver={e=>{if(arrastandoPasta&&arrastandoPasta!==x.id)e.preventDefault()}} onDrop={e=>{e.preventDefault();soltarPasta(x.id)}} onDragEnd={()=>{setArrastandoPasta(null);setPastaArrastavel(null)}}><button type="button" className="pw-folder-cover" title="Detalhes e configurações da galeria" aria-label={"Detalhes e configurações de "+x.titulo} onClick={()=>abrirDetalhesPasta(x)}>{x.capaUrl?<img src={x.capaUrl} alt="" loading={i<6?"eager":"lazy"} fetchPriority={i<3?"high":"auto"} decoding="async" draggable={false}/>:<span className="pw-folder-cover-empty" aria-hidden="true"><ImageIcon size={18}/></span>}<span className="pw-folder-cover-shade"/><span className="pw-drag" aria-hidden="true" title="Arraste para reordenar" onMouseDown={()=>setPastaArrastavel(x.id)} onMouseUp={()=>setPastaArrastavel(null)} onClick={e=>e.stopPropagation()}><DragHandleIcon size={16}/></span><b>{String(i+1).padStart(2,"0")}</b></button><div className="pw-folder-copy">{editandoPasta===x.id?<div className="pw-folder-edit"><input autoFocus value={nomePastaEdicao} onChange={e=>setNomePastaEdicao(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void salvarNomePasta(x)}if(e.key==="Escape"){setEditandoPasta(null);setNomePastaEdicao("")}}} maxLength={120}/><button className="save" onClick={()=>void salvarNomePasta(x)} disabled={!nomePastaEdicao.trim()||salvandoPasta===x.id}>{salvandoPasta===x.id?"Salvando…":"Salvar"}</button><button onClick={()=>{setEditandoPasta(null);setNomePastaEdicao("")}} disabled={salvandoPasta===x.id}>Cancelar</button></div>:<div className="pw-folder-title"><button type="button" className="pw-folder-open" onClick={()=>abrirDetalhesPasta(x)} aria-label={"Detalhes e configurações de "+x.titulo}>{x.titulo}</button><span className={"pw-visibility "+(x.visivel?"published":"hidden")}>{x.visivel?"Publicada":"Oculta"}</span></div>}<p>{`${x.qtd} foto${x.qtd===1?"":"s"}${p.prova?` · ${x.selecao?.fotos.length??0} escolhida${(x.selecao?.fotos.length??0)===1?"":"s"}`:""} · Criada em ${data(x.criado_em)}`}</p></div><StatusPill>{x.etapa==="entrega"?"Entregue":x.etapa==="preparando_entrega"?"Preparando entrega":x.selecao?.finalizada?"Seleção finalizada":p.prova?"Aguardando cliente":"Entrega direta"}</StatusPill><div className="pw-folder-actions"><button className="pw-folder-primary" onClick={()=>abrirAcaoPasta(x)}>{x.etapa==="entrega"?<EyeIcon size={15}/>:x.etapa==="preparando_entrega"||x.selecao?.finalizada?<DownloadIcon size={15}/>:<PlusIcon size={15}/>} {rotuloAcaoPasta(x)}</button><div className="pw-overflow-wrap"><button className={"pw-more folder"+(menuPastaAberta===x.id?" open":"")} aria-label={`Mais ações de ${x.titulo}`} aria-haspopup="menu" aria-expanded={menuPastaAberta===x.id} onClick={()=>{setMenuPastaAberta(v=>v===x.id?null:x.id);setMenuProjetoAberto(false)}}><MoreIcon size={18}/></button>{menuPastaAberta===x.id&&<div className={"pw-overflow-menu folder"+(i>=2&&i>=dados.pastas.length-2?" opens-up":"")} role="menu">
  <div className="pw-menu-label">VISUALIZAR E EDITAR</div>
  <button role="menuitem" onClick={()=>{setMenuPastaAberta(null);setGerenciadorPasta(x.id)}} disabled={!x.qtd}><ImageIcon size={15}/> Gerenciar fotos</button>
  <button role="menuitem" onClick={()=>{setMenuPastaAberta(null);void abrirCapa(x.id,true)}} disabled={!x.qtd}><ImageIcon size={15}/> Escolher capa</button>
  <button role="menuitem" onClick={()=>{setMenuPastaAberta(null);iniciarRenomearPasta(x)}} disabled={salvandoPasta===x.id}><PencilIcon size={15}/> Renomear galeria</button>
  <button role="menuitem" onClick={()=>{setMenuPastaAberta(null);void alternarVisibilidadePasta(x)}} disabled={salvandoPasta===x.id}><EyeIcon size={15}/> {x.visivel?"Ocultar do cliente":"Publicar para o cliente"}</button>
  <div className="pw-menu-sep"/>
  <div className="pw-menu-label">ORDEM NO PROJETO</div>
  <button role="menuitem" onClick={()=>{setMenuPastaAberta(null);moverPasta(i,-1)}} disabled={i===0||reordenandoPastas}><ArrowUpIcon size={15}/> Mover para cima</button>
  <button role="menuitem" onClick={()=>{setMenuPastaAberta(null);moverPasta(i,1)}} disabled={i===dados.pastas.length-1||reordenandoPastas}><ArrowDownIcon size={15}/> Mover para baixo</button>
  <div className="pw-menu-sep"/>
  <button role="menuitem" className="danger" onClick={()=>{setMenuPastaAberta(null);setExcluirPasta(x)}} disabled={salvandoPasta===x.id}><TrashIcon size={15}/> Excluir galeria</button>
 </div>}</div></div></article>)}</div>:<div className="pw-empty pw-empty-guided"><FolderIcon size={27}/><strong>Comece pela primeira galeria</strong><p>Você pode separar as fotos por tema, local ou momento.</p><button className="primary" onClick={()=>setModalPasta(true)}><PlusIcon size={15}/> Criar galeria</button></div>}</section>}

  {aba==="resumo"&&<>
    <section id={galeriaUnica?"pw-gallery-section":undefined} className="pw-project-info pw-overview-card" aria-labelledby="pw-project-info-title">
      {galeriaUnica&&galeriaPrincipal&&<div className="pw-single-cover">{(p.capaUrl||galeriaPrincipal.capaUrl)?<img src={p.capaUrl||galeriaPrincipal.capaUrl!} onError={e=>{if(p.reservaUrl&&e.currentTarget.src!==p.reservaUrl)e.currentTarget.src=p.reservaUrl}} alt="Capa da galeria"/>:<ImageIcon size={34}/>}</div>}
      <div className="pw-details-body">
      <div className="pw-project-info-heading">
        <div>

          <h2 id="pw-project-info-title">Detalhes do projeto</h2>
        </div>
      </div>
      <div className="pw-project-info-badges">

        {galeriaUnica&&<span className="pw-project-info-badge">Galeria única</span>}
        <span className="pw-project-info-badge">{p.prova?"Seleção de fotos":"Entrega direta"}</span>
        <StatusPill>{etapaProjeto}</StatusPill>
      </div>
      <div className="pw-project-info-layout">
        <div className="pw-project-info-main">
          <dl className="pw-info-fields">
            <div className="pw-info-field">
              <dt>Cliente</dt>
              <dd><span className="pw-info-client-avatar" aria-hidden="true">{dados.cliente?.avatarUrl?<img src={dados.cliente.avatarUrl} alt=""/>:(dados.cliente?.nome?.split(/\s+/).filter(Boolean).slice(0,2).map(nome=>nome[0]?.toLocaleUpperCase("pt-BR")).join("")||"—")}</span>
                <span className="pw-info-client-copy"><strong>{dados.cliente?.nome||"Sem cliente vinculado"}</strong>
                {dados.cliente?.email&&<small>{dados.cliente.email}</small>}
                {dados.cliente?.telefone&&<small>{dados.cliente.telefone}</small>}</span></dd>
            </div>
            <div className="pw-info-field"><dt>Última atualização</dt><dd>{data(p.atualizado_em)}</dd></div>
            <div className="pw-info-field"><dt>Criado em</dt><dd>{data(p.criado_em)}</dd></div>
          </dl>
        </div>
      </div>
      {galeriaUnica&&(galeriaPrincipal?<div className="pw-single-actions"><PanelButton primary onClick={()=>router.push(`/upload?galeria=${galeriaPrincipal.id}&projeto=${id}`)}><PlusIcon size={15}/> {galeriaPrincipal.qtd>0?"Adicionar mais fotos":"Enviar fotos"}</PanelButton><PanelButton onClick={()=>setGerenciadorPasta(galeriaPrincipal.id)} disabled={!galeriaPrincipal.qtd}><ImageIcon size={15}/> Gerenciar fotos</PanelButton>{!p.prova&&galeriaPrincipal.qtd>0&&<button type="button" onClick={()=>router.push(`/dashboard/entrega/${galeriaPrincipal.id}`)}><DownloadIcon size={15}/> {rotuloAcaoPasta(galeriaPrincipal)}</button>}</div>:<p role="alert">Não foi possível localizar a galeria principal.</p>)}
      </div>
    </section>
  </>}

  {aba==="resumo"&&p.prova&&<section id="pw-selecao" className="pw-section"><div className="pw-section-head"><div><span>SELEÇÃO</span><h2>Todas as escolhas em um só lugar</h2><p>Veja as fotos escolhidas e os comentários de cada galeria. O cliente pode selecionar diretamente no link compartilhado.</p></div><div className="pw-head-buttons"><PanelButton primary onClick={()=>void copiarSelecao()} disabled={!totalSelecionadas}>Copiar nomes</PanelButton><PanelButton onClick={exportarSelecao} disabled={!totalSelecionadas}>Exportar CSV</PanelButton></div></div>{dados.pastas.map(x=><article className="pw-selection" key={x.id}><div><strong>{galeriaUnica?"Galeria principal":x.titulo}</strong><p>{x.selecao?resumoEscolhas(x.selecao):"O cliente ainda não começou a selecionar."}</p></div><div className="pw-selection-actions"><StatusPill>{x.selecao?.finalizada?"Seleção finalizada":"Aguardando cliente"}</StatusPill><PanelButton onClick={()=>setSelecaoModal(x.id)} disabled={!x.selecao}>Ver seleção</PanelButton>
   {x.selecao?.finalizada&&isProof(x)&&<PanelButton onClick={()=>setReabrir(x)}>Reabrir seleção</PanelButton>}
 </div></article>)}{!dados.pastas.length&&<div className="pw-empty">Nenhuma galeria neste projeto.</div>}</section>}

  {aba==="resumo"&&p.prova&&<section id="pw-entrega" className="pw-section"><div className="pw-section-head"><div><span>ENTREGA</span><h2>{galeriaUnica?"Acompanhe a entrega das fotos":"Acompanhe cada galeria até a publicação"}</h2><p>{galeriaUnica?"As fotos ficam em uma única galeria, no mesmo link do projeto.":"O cliente recebe todas as galerias pelo mesmo link."}</p></div></div>{dados.pastas.length?<><div className="panel-delivery">
    <div><strong>{`${entregues} de ${dados.pastas.length} ${dados.pastas.length===1?"galeria":"galerias"}`}</strong>
    <p>{`Validade do link · ${p.link_ate?dataPrazo(p.link_ate):"Sem prazo definido"}`}</p></div>
    <PanelButton onClick={()=>void copiarLinkProjeto()} disabled={!publicUrl}><CopyIcon size={16}/> Copiar link</PanelButton>
  </div><div className="pw-delivery-list">{dados.pastas.map(x=><article key={x.id}><div><strong>{galeriaUnica?"Galeria principal":x.titulo}</strong>
    {x.etapa==="entrega" && x.entrega_publicada_em && <p>{data(x.entrega_publicada_em)}</p>}
    <p>{x.etapa==="entrega"?"Entregue · fotos finais publicadas":x.etapa==="preparando_entrega"?"Preparando entrega":x.selecao?.finalizada?"Seleção finalizada · pronta para edição":p.prova?"Aguardando cliente":"Entrega direta"}</p></div><PanelButton primary={x.etapa!=="entrega"} onClick={()=>router.push(`/dashboard/entrega/${x.id}`)} disabled={p.prova&&!x.selecao?.finalizada&&x.etapa!=="preparando_entrega"&&x.etapa!=="entrega"}>{x.etapa==="entrega"?"Revisar entrega":x.etapa==="preparando_entrega"?"Continuar entrega":"Preparar entrega"}</PanelButton></article>)}</div></>:<div className="pw-empty pw-empty-guided"><FolderIcon size={27}/><strong>Comece pela primeira galeria</strong><p>Crie uma galeria para o cliente selecionar as fotos e você preparar a entrega.</p><button className="primary" onClick={()=>setModalPasta(true)}><PlusIcon size={15}/> Criar galeria</button></div>}</section>}

  {aba==="atividade"&&<section className="pw-section"><div className="pw-section-head"><div><span>ATIVIDADE</span><h2>O que aconteceu no projeto</h2><p>Visualizações, comentários, seleções e downloads aparecem em uma linha do tempo.</p></div></div><div className="pw-timeline">{dados.eventos.length?dados.eventos.map(e=>{const pasta=dados.pastas.find(x=>x.id===e.entidade_id||x.publicRef===e.entidade_id);return <article key={e.id}><i/><div><strong>{EVENTOS[e.evento]||e.evento.replaceAll("_"," ")}</strong><p>{`${pasta?.titulo||"Projeto"}${typeof e.detalhes?.arquivo==="string"?` · ${e.detalhes.arquivo}`:""}`}</p></div><time>{data(e.criado_em)}</time></article>}):<div className="pw-empty">As novas interações do cliente aparecerão aqui.</div>}</div></section>}

  {configuracoesAbertas&&<FoturaDrawer size="wide" title="Configurações do projeto" description={p.nome} onClose={fecharConfiguracoes} suspended={modalCapa||modalExcluirProjeto} footer={
    <div className="pw-settings-savebar"><span role="status" style={{overflowWrap:"anywhere"}}>{videoOcupado?"Preparando vídeo de abertura…":"As mudanças são aplicadas depois de salvar."}</span><PanelButton primary className="pw-save" onClick={()=>void salvarConfiguracoes()} disabled={salvando||videoOcupado}><CheckIcon size={16}/>{salvando?"Salvando…":"Salvar alterações"}</PanelButton></div>
  }>
  <section className="pw-section pw-settings-section pw-project-settings-drawer-content">


    <div className="pw-settings-drawer-layout">
    <nav className="pw-config-nav" aria-label="Categorias das configurações">
      {(["projeto","abertura","selecao","vendas","avancado"] as ConfigSecao[]).map(sec=>
        <button key={sec} type="button" className={configSecao===sec?"on":""} aria-current={configSecao===sec?"page":undefined} disabled={videoOcupado} onClick={e=>{setConfigSecao(sec);e.currentTarget.closest(".ft-drawer-content")?.scrollTo({top:0})}}>
          {sec==="projeto"?<FolderIcon size={16}/>:sec==="abertura"?<SparklesIcon size={16}/>:sec==="selecao"?<CheckIcon size={16}/>:sec==="vendas"?<ShoppingBagIcon size={16}/>:<SettingsIcon size={16}/>}
          <span>{sec==="projeto"?"Projeto e acesso":sec==="abertura"?"Abertura":sec==="selecao"?"Seleção":sec==="vendas"?"Fotos extras":"Avançado"}</span>
        </button>)}
    </nav>
    <div className="pw-settings-drawer-main">
    <div className="pw-config-grid" data-active={configSecao}><div className="pw-config-column">
   <div className="pw-config-intro"><ProjectCinematicSettings allowIntro={accessPlan.intro} allowVideo={accessPlan.video} projeto={id} nome={nome} descricao={descricao} pastas={dados.pastas} value={abertura} onChange={setAbertura} token={token} onVideoBusy={setVideoOcupado} saving={salvando}/></div>
<div className="pw-config-card pw-config-identity"><h3>Detalhes do projeto</h3><label className="pw-field">Nome<input name="project-title" autoComplete="off" value={nome} onChange={e=>setNome(e.target.value)}/></label>
<label className="pw-field">Descrição<textarea value={descricao} onChange={e=>setDescricao(e.target.value)} placeholder="Opcional"/></label></div><div className="pw-config-card pw-config-identity"><h3>Evento</h3><label className="pw-field">Tipo do evento (opcional)<input type="text" name="project-event-category" autoComplete="off" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" maxLength={80} placeholder="Ex. Casamento" value={evento.tipo} onChange={e=>setEvento({...evento,tipo:e.target.value})}/></label>
<label className="pw-field">Data do evento (opcional)<input type="date" min="0001-01-01" max="9999-12-31" value={evento.data} onChange={e=>setEvento({...evento,data:e.target.value})}/></label>
<p className="pw-note">A capa mostra apenas os dados preenchidos, acima do nome do projeto.</p>
</div><div className="pw-config-card pw-config-identity"><h3>Cliente</h3><label className="pw-field">Cliente<select value={clienteId} onChange={e=>setClienteId(e.target.value)}><option value="">Sem cliente vinculado</option>{dados.clientes.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select></label></div><div className="pw-config-card pw-config-identity"><h3>Capa</h3><div className="pw-cover-config"><div>{p.capaUrl?<img src={p.capaUrl} alt="" onError={e=>{if(p.reservaUrl&&e.currentTarget.src!==p.reservaUrl)e.currentTarget.src=p.reservaUrl}}/>:<span>Sem capa</span>}</div>{p.capaPreservada?<section>{confirmarRemocao?<><p role="alert">Remover a capa? Para voltar a usar uma foto de fundo, será necessário o Profissional ou Studio. A foto continuará na galeria.</p><button type="button" disabled={salvandoCapa} onClick={()=>setConfirmarRemocao(false)}>Cancelar</button><button type="button" disabled={salvandoCapa} onClick={()=>void removerCapaPreservada()}>Confirmar remoção</button></>:<button type="button" onClick={()=>setConfirmarRemocao(true)}>Remover capa preservada</button>}</section>:<button onClick={()=>void abrirCapa()} disabled={!dados.pastas.length}>Escolher capa do projeto</button>}</div>{p.capaPreservada&&<p className="pw-note">Esta foto continua na capa. Para substituí-la, assine o Profissional ou Studio. <a href="/configuracoes?aba=planos&plano=profissional">Ver planos</a></p>}<p className="pw-note">A imagem aparece nas galerias que ainda não têm uma capa própria e é usada por padrão no compartilhamento.</p>
    <GalleryDesigner design={accessPlan.design} crop={accessPlan.cover} {...p.heroPreview} value={appearance} change={setAppearance} title={nome} event={evento} cover={p.capaUrl} photos={dados.pastas.map(g=>g.capaUrl||"")}/>
    <hr style={{margin:"20px 0",opacity:.2}}/><h3>Prévia de compartilhamento</h3>
    <ProjectSocialCropEditor value={socialCrop} onChange={setSocialCrop} imageUrl={socialCrop.foto?ogUrl:p.capaUrl} title={nome} description={descricao} choose={()=>void abrirCapa(undefined,false,true)} canChoose={dados.pastas.some(x=>x.visivel)} disabled={salvando} blocked={((p.tem_senha||Boolean(senha.trim()))&&!ogCapaAutorizada)||watermarkAtivo||Boolean(linkAte)}/>
    {(p.tem_senha||Boolean(senha.trim()))?
      <div className="pw-og-permission"><Toggle label="Mostrar capa no compartilhamento, mesmo com senha" value={ogCapaAutorizada} set={setOgCapaAutorizada}/>
      <p className="pw-note">Se ativar, qualquer pessoa que receber o link poderá ver somente a capa na prévia, antes de digitar a senha. Essa imagem também pode ficar salva no cache do WhatsApp depois de você desativar a opção.</p></div>
      :<p className="pw-note">Este projeto não exige senha: a capa será mostrada automaticamente na prévia. Se adicionar uma senha, escolha explicitamente se deseja continuar exibindo a capa.</p>}
    </div>
</div><div className="pw-config-column"><div className="pw-config-card pw-config-proof"><span>ESCOLHAS DO CLIENTE</span><h3>Seleção de fotografias</h3><Toggle label="Permitir que o cliente escolha as fotos" value={prova} set={v=>{setProva(v);if(!dados.pastas.some(g=>g.entrega_publicada_em)){setIndividual(!v);setZip(!v)}}}/><label className="pw-field">{galeriaUnica?"Limite de fotos":"Limite de fotos por galeria"}<input type="number" min="0" value={limite} onChange={e=>setLimite(e.target.value)}/><small>{galeriaUnica?"0 = sem limite.":"0 = sem limite. O limite vale para cada galeria."}</small></label><label className="pw-field">Prazo da seleção<input type="date" value={prazo} onChange={e=>setPrazo(e.target.value)}/></label><hr style={{margin:"20px 0",opacity:.2}}/><h3>Marca-d’água</h3>{!accessPlan.logoMark&&<p className="pw-note">Marca simples incluída. Logo do estúdio a partir do Essencial. {preservedLogo?"A proteção atual continua ativa até você desativá-la. ":""}<a href="/configuracoes?aba=planos&plano=essencial">Ver planos</a></p>}<Toggle disabled={!accessPlan.logoMark&&!p.watermark_ativo} label="Proteger prévias com marca-d’água" value={watermarkAtivo} set={toggleMark}/><p className="pw-note">Aplicada nas fotos de seleção pelo servidor. A entrega final e os originais permanecem intactos.</p>{watermarkAtivo&&<><label className="pw-field">Tipo<select value={watermark.tipo} onChange={e=>setWatermark(v=>({...v,tipo:e.target.value as WatermarkStyle["tipo"]}))}><option value="texto">Texto</option><option value="logo" disabled={!allowLogo}>Logotipo do estúdio</option></select></label><label className="pw-field">{watermark.tipo==="logo"?"Texto de segurança caso o logo não esteja disponível":"Texto da marca"}<input maxLength={64} value={watermark.texto} onChange={e=>setWatermark(v=>({...v,texto:e.target.value}))} placeholder="Nome do estúdio (automático)"/></label><label className="pw-field">Posição<select value={watermark.posicao} onChange={e=>setWatermark(v=>({...v,posicao:e.target.value as WatermarkStyle["posicao"]}))}><option value="repetida">Repetida na fotografia</option><option value="centro">Centro</option><option value="inferior">Canto inferior direito</option></select></label><label className="pw-field">Tamanho<select value={watermark.tamanho} onChange={e=>setWatermark(v=>({...v,tamanho:e.target.value as WatermarkStyle["tamanho"]}))}><option value="pequeno">Pequeno</option><option value="medio">Médio</option><option value="grande">Grande</option></select></label><label className="pw-field">Opacidade — {watermarkOpacidade}%<input type="range" min={5} max={70} value={watermarkOpacidade} onChange={e=>setWatermarkOpacidade(Number(e.target.value))}/></label></>}</div>
<div className="pw-config-card pw-config-downloads"><h3>Download de originais</h3>
<Toggle label="Foto individual" value={individual} set={v=>{downloadEdits.current.individual=true;setIndividual(v)}}/>
<Toggle label="Galeria em ZIP" value={zip} set={v=>{downloadEdits.current.zip=true;setZip(v)}}/>
{prova&&(individual||zip)&&dados.pastas.some(g=>g.etapa!=="entrega"&&!g.entrega_publicada_em)&&<p className="pw-note" role="alert">Atenção! As provas continuam bloqueadas até a entrega. Ao publicar, o cliente poderá baixar todos os originais, individualmente e em ZIP.</p>}{prova&&!individual&&!zip&&<p className="pw-note">Ao publicar a entrega, os downloads individuais e em ZIP serão ativados para as fotos finais.</p>}</div>
<div className="pw-config-card pw-config-access"><span>PRIVACIDADE</span><h3>Link e acesso do cliente</h3><p className="pw-note">Defina até quando o link funciona e se será necessário uma senha para abrir o projeto.</p><label className="pw-field">Validade do link<input type="date" value={linkAte} onChange={e=>setLinkAte(e.target.value)}/></label>
<div className="pw-security-actions">
  <PanelButton onClick={()=>{setSenha("");setEditarSenha(!editarSenha)}}>{editarSenha?"Cancelar":p.tem_senha?"Alterar senha":"Adicionar senha"}</PanelButton>
  {p.tem_senha&&<button type="button" className="danger-lite" onClick={()=>void removerSenha()}>Remover senha</button>}
</div>
{editarSenha&&<label className="pw-field">Nova senha do projeto
  <input type="password" autoComplete="new-password" name="gallery-new-passphrase" data-1p-ignore="true" data-lpignore="true" maxLength={256} value={senha} onChange={e=>setSenha(e.target.value)}/>
</label>}
</div>

<div className="pw-config-card pw-config-protection"><span>EXPERIÊNCIA DO CLIENTE</span><h3>Ajuda ao cliente</h3><p className="pw-note">Mostre um guia para o cliente na primeira vez que ele abrir a galeria.</p><Toggle label="Guia na primeira visita" value={assistenteAtivo} set={setAssistenteAtivo}/></div>
<div className="pw-config-card pw-config-extras"><span>OPCIONAL</span><h3>Venda de fotografias adicionais</h3><Toggle label="Permitir compra de fotos adicionais" value={vendaExtras&&dados.comercial.vendaFotosDisponivel} set={setVendaExtras} disabled={!dados.comercial.vendaFotosDisponivel}/><label className="pw-field">Preço por foto extra neste projeto (R$)<input value={precoExtra} onChange={e=>setPrecoExtra(e.target.value.replace(/[^0-9,.]/g,""))} placeholder="Ex: 8,00" disabled={!vendaExtras||!dados.comercial.vendaFotosDisponivel}/></label>{dados.comercial.vendaFotosDisponivel?<p className="pw-note">Receba via PIX direto. O preço deste projeto pode ser diferente do padrão do perfil. Confira o pagamento em Vendas.</p>:(!dados.comercial.assinaturaAtiva || isFreePlan(dados.comercial.planoCodigo))?<ExtrasPlanNotice/>:<p className="pw-note commercial-warning"><a href="/perfil#pix">Cadastre o PIX, o nome do estúdio e o preço no Perfil.</a></p>}</div>
  </div></div>
  {configSecao==="avancado"&&<div className="pw-config-advanced-note"><SettingsIcon size={18}/><p>Estas ações são permanentes e não afetam as demais configurações até que você as confirme.</p></div>}
  {configSecao==="avancado"&&<div className="pw-danger-zone"><div><span>ZONA DE PERIGO</span><h3>Excluir este projeto</h3><p>{`Remove permanentemente o projeto, ${dados.pastas.length} ${dados.pastas.length===1?"galeria":"galerias"}, ${totalFotos} ${totalFotos===1?"foto":"fotos"}, seleções, comentários, entregas e dados associados.`}</p></div><button type="button" onClick={()=>{setConfirmacaoProjeto("");setErroExclusaoProjeto("");setDiscard("initial");setModalExcluirProjeto(true)}}>Excluir projeto</button></div>}
  </div>
  </div>
  </section></FoturaDrawer>}

  {aba==="vendas"&&<section className="pw-section">{(!dados.comercial.assinaturaAtiva || isFreePlan(dados.comercial.planoCodigo)) && <ExtrasPlanNotice/>}<Metrics><Metric label="Volume pago" value={volumePago}/><Metric label="Fotos extras" value={extras}/><Metric label="Vendas" value={vendasPagas.length}/></Metrics><p className="pw-sales-note">Somente vendas pagas entram nos números acima; a lista abaixo mostra todas.</p><div className="pw-sales-list">{dados.vendas.length?dados.vendas.map(v=>{const pasta=dados.pastas.find(x=>x.id===v.galeria);return <article key={v.id}><div><strong>{pasta?.titulo||"Galeria"}</strong><p>{`${v.qtd_extras} foto${v.qtd_extras===1?"":"s"} extra${v.qtd_extras===1?"":"s"} · ${data(v.criado_em)}`}</p></div><div><strong>{dinheiro(v.valor_total_centavos,v.moeda)}</strong><StatusPill>{statusVenda(v.status)}</StatusPill></div></article>}):<div className="pw-empty">Nenhuma venda registrada neste projeto.</div>}</div></section>}
 </main>

 {pastaNoPainel&&<FolderSettingsDrawer
    pasta={pastaNoPainel} prova={p.prova}
    saving={salvandoPasta===pastaNoPainel.id||reordenandoPastas}
    onClose={()=>setPastaDetalhes(null)}
    onRename={async novoNome=>{
      await post({acao:"atualizar_pasta",projetoId:id,pastaId:pastaNoPainel.id,nome:novoNome});
      setDados(atual=>atual?{...atual,pastas:atual.pastas.map(x=>x.id===pastaNoPainel.id?{...x,titulo:novoNome}:x)}:atual);
      notify("Nome da galeria atualizado.");
    }}
    onVisibility={()=>alternarVisibilidadePasta(pastaNoPainel)}
    onCover={()=>{setPastaDetalhes(null);void abrirCapa(pastaNoPainel.id,true)}}
    onManage={()=>{setPastaDetalhes(null);setGerenciadorPasta(pastaNoPainel.id)}}
    onAction={()=>{setPastaDetalhes(null);abrirAcaoPasta(pastaNoPainel)}}
    actionLabel={rotuloAcaoPasta(pastaNoPainel)}
  />}
 {gerenciadorPasta&&<ProjectPhotoManager projetoId={id} galeriaUnica={galeriaUnica} pastas={dados.pastas.map(x=>({id:x.id,titulo:x.titulo,etapa:x.etapa,qtd:x.qtd}))} pastaInicial={gerenciadorPasta} fechar={()=>setGerenciadorPasta(null)} atualizar={(origem,{capa,movidas=[],destino})=>setDados(prev=>{
   if(!prev)return prev;
   const projeto=prev.projeto;
   const removeCapa=projeto.capa_galeria_id===origem&&movidas.includes(projeto.capa_arquivo??"");
   return {...prev,projeto:capa&&galeriaUnica?{...projeto,capa_galeria_id:origem,capa_arquivo:capa.nome,capaUrl:capa.thumb}:removeCapa?{...projeto,capa_galeria_id:null,capa_arquivo:null,capaUrl:null}:projeto,
     pastas:prev.pastas.map(g=>{
       if(g.id===destino)return {...g,qtd:g.qtd+movidas.length};
       if(g.id!==origem)return g;
       if(capa)return {...g,capa:capa.nome,capaUrl:capa.thumb};
       const perdeuCapa=movidas.includes(g.capa??"");
       return {...g,qtd:Math.max(0,g.qtd-movidas.length),...(perdeuCapa?{capa:null,capaUrl:null}:{})};
     })};
 })}/>}
 <ProjectShareCenter key={id} previous={p.convite_email&&p.convite_enviado_em?{email:p.convite_email,sentAt:p.convite_enviado_em}:null} email={dados.cliente?.email??""} allowed={dados.comercial.envioEmail}
 enviar={(email,requestId)=>post({acao:"convidar_cliente",projetoId:id,email,requestId})}
 aberto={compartilharAberto} galeriaUnica={galeriaUnica} fechar={()=>setCompartilharAberto(false)} nome={p.nome} url={publicUrl} displayUrl={canonicalUrl} cliente={dados.cliente?.nome??null} protegido={p.tem_senha} linkAte={p.link_ate} prova={p.prova} downloadAtivo={p.download_ativo} downloadIndividual={p.download_individual} downloadCompleto={p.download_completo} downloadTamanho={p.download_tamanho} downloadPin={p.download_pin_configurado} pastas={dados.pastas} copiar={()=>{void copiarLinkProjeto();setCompartilharAberto(false)}}/>
 {modalPasta&&!galeriaUnica&&<div className="pw-modal" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!criandoPasta)setModalPasta(false)}}><form className="pw-modal-card" onSubmit={criarPasta}><div className="pw-modal-head"><div><span>NOVA GALERIA</span><h2>Organize mais fotografias</h2><p>Esta galeria será exibida dentro do mesmo link do projeto.</p></div><button type="button" onClick={()=>setModalPasta(false)} disabled={criandoPasta}><CloseIcon size={18}/></button></div><label className="pw-field">Nome da galeria<input autoFocus value={nomePasta} onChange={e=>setNomePasta(e.target.value)} placeholder="Ex.: Bastidores, Retratos ou Destaques" required/></label><div className="pw-modal-actions"><button type="button" onClick={()=>setModalPasta(false)} disabled={criandoPasta}>Cancelar</button><button className="primary" type="submit" disabled={!nomePasta.trim()||criandoPasta}>{criandoPasta?"Criando…":"Criar galeria e adicionar fotos"}</button></div></form></div>}

 {modalExcluirProjeto&&<div className="pw-modal pw-project-modal-above-drawer" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!excluindoProjeto){setModalExcluirProjeto(false);setConfirmacaoProjeto("")}}}><div className="pw-modal-card pw-danger-modal" role="dialog" aria-modal="true" aria-labelledby="pw-delete-project-title" onKeyDown={e=>{if(e.key==="Escape"&&!excluindoProjeto){setModalExcluirProjeto(false);setConfirmacaoProjeto("")}}}><div className="pw-modal-head"><div><span>ZONA DE PERIGO</span><h2 id="pw-delete-project-title">Excluir “{p.nome}”?</h2><p>Esta ação não pode ser desfeita. Todas as galerias, fotos, thumbnails, seleções, comentários, entregas e vendas relacionadas a este Projeto serão removidas.</p></div><button type="button" onClick={()=>{setModalExcluirProjeto(false);setConfirmacaoProjeto("")}} disabled={excluindoProjeto}><CloseIcon size={18}/></button></div><div className="pw-danger-summary"><strong>{`${dados.pastas.length} galeria${dados.pastas.length===1?"":"s"} · ${totalFotos} foto${totalFotos===1?"":"s"}`}</strong><span>O link público do Projeto também deixará de funcionar imediatamente.</span></div><label className="pw-field pw-confirm-field">Para confirmar, digite exatamente <b>{p.nome}</b><input autoFocus autoComplete="off" value={confirmacaoProjeto} disabled={excluindoProjeto} onChange={e=>{setDiscard("initial");setErroExclusaoProjeto("");setConfirmacaoProjeto(e.target.value)}} placeholder={p.nome}/></label>{erroExclusaoProjeto&&<p className="pw-delete-error" role="alert">{erroExclusaoProjeto}</p>}
 {discard!=="initial"&&<label style={{display:"flex",alignItems:"center",gap:8,marginBlock:12}}>
   <input type="checkbox" checked={discard==="confirmed"} disabled={excluindoProjeto} onChange={e=>setDiscard(e.target.checked?"confirmed":"warning")}/>
   Entendo que as fotos ainda em envio serão descartadas.
 </label>}<div className="pw-modal-actions"><button type="button" onClick={()=>{setModalExcluirProjeto(false);setConfirmacaoProjeto("")}} disabled={excluindoProjeto}>Cancelar</button><button type="button" className="pw-delete-project" onClick={()=>void confirmarExclusaoProjeto()} disabled={excluindoProjeto||discard==="warning"||confirmacaoProjeto.trim()!==p.nome}>{excluindoProjeto?"Excluindo…":discard!=="initial"?"Descartar envios e excluir projeto":"Excluir projeto permanentemente"}</button></div></div></div>}

 <ConfirmDialog open={Boolean(reabrir)} title="Reabrir seleção?"
   description={`O cliente poderá alterar as escolhas em “${reabrir?.titulo || p.nome}”. As fotos e os comentários serão mantidos. A entrega ficará bloqueada até nova finalização. Os prazos não mudam. Se já venceram, prorrogue-os nas configurações do projeto.`}
   confirmLabel="Reabrir seleção" loading={reabrindo} onConfirm={()=>void confirmarReabertura()} onCancel={()=>setReabrir(null)}/>
 <ConfirmDialog open={Boolean(excluirPasta)} title={excluirPasta?`Excluir “${excluirPasta.titulo}”?`:"Excluir galeria?"} description={excluirPasta?`Esta ação é permanente: ${excluirPasta.qtd} foto${excluirPasta.qtd===1?"":"s"}, seleção, comentários e dados de entrega desta galeria serão excluídos. Se ela estiver sendo usada como origem da capa do Projeto, a capa também será removida.`:""} confirmLabel="Excluir galeria" cancelLabel="Cancelar" danger loading={excluindoPasta} onConfirm={()=>void confirmarExclusaoPasta()} onCancel={()=>{if(!excluindoPasta)setExcluirPasta(null)}}/>

 {selecaoModal&&dados.pastas.find(x=>x.id===selecaoModal)?.selecao&&<ModalSelecao uid={p.user_id} galeriaId={selecaoModal} titulo={dados.pastas.find(x=>x.id===selecaoModal)?.titulo||"Galeria"} selecao={dados.pastas.find(x=>x.id===selecaoModal)!.selecao!} onFechar={()=>setSelecaoModal(null)}/>}
 {modalCapa&&<div className="pw-modal pw-project-modal-above-drawer" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!salvandoCapa)setModalCapa(false)}}><div className="pw-modal-card pw-cover-modal" role="dialog" aria-modal="true" aria-label={capaSocial?"Escolher foto de compartilhamento":capaIndividual?"Escolher capa da galeria":"Escolher capa do projeto"} onKeyDown={e=>{if(e.key==="Escape"&&!salvandoCapa){e.stopPropagation();setModalCapa(false)}}}><div className="pw-modal-head"><div><span>{capaSocial?"PRÉVIA DE COMPARTILHAMENTO":capaIndividual?"CAPA DA GALERIA":"CAPA DO PROJETO"}</span><h2>{capaSocial?"Escolha uma foto para o link":capaIndividual?dados.pastas.find(x=>x.id===pastaCapa)?.titulo:"Escolha uma foto de qualquer galeria"}</h2><p>{capaSocial?"A foto será usada somente na prévia após salvar as configurações.":capaIndividual?"Escolha a foto que representa esta galeria.":"Usada nas galerias que ainda não têm uma capa própria."}</p></div><button type="button" onClick={()=>setModalCapa(false)} disabled={salvandoCapa}><CloseIcon size={18}/></button></div>{capaIndividual&&dados.pastas.find(x=>x.id===pastaCapa)?.capa&&<button className="pw-cover-reset" type="button" disabled={salvandoCapa} onClick={()=>void removerCapaPasta()}>Usar capa do projeto</button>}{!capaIndividual&&<label className="pw-field">Galeria<select value={pastaCapa} onChange={e=>void carregarFotosCapa(e.target.value)}>{dados.pastas.filter(x=>!capaSocial||x.visivel).map(x=><option key={x.id} value={x.id}>{x.titulo}</option>)}</select></label>}{carregandoCapa?<div className="pw-empty">Carregando fotos…</div>:fotosCapa.length?<div className="pw-cover-grid">{fotosCapa.map((f,index)=>{
 const label=`Foto ${String(index+1).padStart(2,"0")}`;
 return <button type="button" key={f.nome} title={photoLabel(f.nome,index)} aria-label={`Usar ${label} como capa`} aria-pressed={capaSocial?socialCrop.foto?.pastaId===pastaCapa&&socialCrop.foto?.arquivo===f.nome:capaIndividual?dados.pastas.find(x=>x.id===pastaCapa)?.capa===f.nome:p.capa_arquivo===f.nome&&p.capa_galeria_id===pastaCapa} onClick={()=>void definirCapa(f)} disabled={salvandoCapa}><img src={f.url} alt="" loading={index<6?"eager":"lazy"} fetchPriority={index<3?"high":"auto"} decoding="async"/><span>{label}</span></button>})}</div>:<div className="pw-empty">Esta galeria ainda não tem fotos.</div>}</div></div>}
 </div>
}

function Toggle({label,value,set,disabled}:{label:string;value:boolean;set:(v:boolean)=>void;disabled?:boolean}){return <label className={"pw-toggle"+(disabled?" disabled":"")}><input type="checkbox" checked={value} onChange={e=>set(e.target.checked)} disabled={disabled}/><span/><b>{label}</b></label>}

const css=`
.pw-cover-reset{margin:0 0 18px;padding:10px 14px;border:1px solid var(--ft-border);border-radius:10px;background:var(--ft-surface);color:var(--ft-accent-ink);cursor:pointer}.pw-cover-grid button[aria-pressed="true"]{outline:3px solid #1d4ed8;outline-offset:2px}

.pw-page{min-height:100vh;background:linear-gradient(180deg,var(--ft-bg-start),var(--ft-bg-end));color:var(--ft-text)}
.pw-shell{max-width:1120px;margin:0 auto;padding:40px 40px 80px}
.pw-state{min-height:100vh;display:grid;place-items:center;padding:24px;color:#74788f}.pw-state-card{width:min(440px,100%);box-sizing:border-box;padding:26px;border:1px solid var(--ft-border);border-radius:var(--ft-radius-panel);background:var(--ft-surface);box-shadow:var(--ft-shadow-card);text-align:center}.pw-state-card strong{display:block;color:var(--ft-text);font-size:18px}.pw-state-card span{display:block;margin-top:8px;color:var(--ft-text-muted);font-size:var(--ft-font-sm);line-height:1.55}.pw-state-card>div{display:flex;justify-content:center;gap:8px;margin-top:20px;flex-wrap:wrap}.pw-state-card button{min-height:38px;border:0;border-radius:var(--ft-radius-control);background:var(--ft-brand-gradient);color:#fff;padding:0 12px;font:700 var(--ft-font-sm) inherit;cursor:pointer}.pw-state-card button.secondary{border:1px solid var(--ft-border);background:var(--ft-surface-muted);color:var(--ft-accent-ink)}
.pw-head{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin-bottom:20px}
.pw-head-copy{min-width:0}
.pw-back{display:inline-flex;align-items:center;gap:6px;border:0;background:none;padding:0;color:#1d4ed8;font-size:var(--ft-font-sm);font-weight:700;font-family:inherit;cursor:pointer}
.pw-head p{margin:10px 0 5px;color:#6f76a0;font-size:10px;font-weight:700;letter-spacing:1.8px}
.pw-head h1{max-width:760px;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:30px;font-weight:600;letter-spacing:-.65px}
.pw-status{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}
.pw-status span{padding:4px 7px;border:1px solid #ddd7e8;border-radius:999px;background:rgba(250,248,253,.7);color:#74788c;font-size:var(--ft-font-xs);font-weight:700}
.pw-head-actions{display:flex;align-items:center;gap:7px;flex:none}
.pw-head-actions>button,.pw-section button,.pw-head-buttons button,.pw-overview-card button{min-height:36px;border:1px solid #d0c7e2;border-radius:var(--ft-radius-control);background:var(--ft-surface);color:#4a5067;padding:0 11px;font-size:var(--ft-font-sm);font-weight:700;font-family:inherit;text-decoration:none;cursor:pointer}
.pw-head-actions button:disabled,.pw-section button:disabled,.pw-overview-card button:disabled{opacity:.48;cursor:default}
.primary{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:0!important;background:linear-gradient(90deg,var(--ft-brand-blue),var(--ft-brand-purple))!important;color:#fff!important}
.pw-notice{margin-bottom:14px;padding:9px 11px;border:1px solid #d7cee8;border-radius:var(--ft-radius-control);background:#f8f5fb;color:#5e637a;font-size:var(--ft-font-sm)}
.pw-tabs{display:flex;align-items:center;gap:22px;overflow:auto;margin-bottom:18px;border-bottom:1px solid var(--ft-border)}
.pw-tabs button{position:relative;flex:none;border:0;background:transparent;padding:10px 1px 11px;color:#777c91;font-size:var(--ft-font-sm);font-weight:700;font-family:inherit;cursor:pointer}
.pw-tabs button.on{color:#2e354d}
.pw-tabs button.on:after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;border-radius:999px;background:#5d67a7}
.pw-tabs button.secondary{margin-left:auto;color:var(--ft-accent-ink)}
.pw-overflow-wrap{position:relative;display:inline-flex}
.pw-more{display:inline-grid;place-items:center;width:38px;min-width:38px!important;height:36px!important;min-height:36px!important;padding:0!important;border:1px solid #d0c7e2!important;border-radius:var(--ft-radius-control)!important;background:var(--ft-surface)!important;color:#555c74!important;font:800 14px/1 inherit!important;letter-spacing:1px;cursor:pointer}
.pw-more:hover,.pw-more.open{border-color:#bfb4d8!important;background:#f1edf7!important;color:#40395f!important}
.pw-more.folder{width:34px;min-width:34px!important;height:32px!important;min-height:32px!important;border-radius:var(--ft-radius-control)!important;background:#f8f5fb!important}
.pw-overflow-menu{position:absolute;right:0;top:calc(100% + 7px);z-index:50;display:grid;min-width:220px;padding:5px;border:1px solid #d8d1e7;border-radius:var(--ft-radius-card);background:#fbfafd;box-shadow:0 16px 36px rgba(43,35,72,.15)}
.pw-overflow-menu button,.pw-overflow-menu a{display:flex;align-items:center;width:100%;min-height:34px;box-sizing:border-box;border:0!important;border-radius:var(--ft-radius-control)!important;background:transparent!important;color:#535a72!important;padding:7px 9px!important;font-size:var(--ft-font-sm)!important;font-weight:600!important;font-family:inherit!important;text-decoration:none;text-align:left;cursor:pointer}
.pw-overflow-menu button:hover,.pw-overflow-menu a:hover,.pw-overflow-menu button.active{background:#efebf7!important;color:#30294f!important}
.pw-overflow-menu button:disabled{opacity:.42;cursor:default}
.pw-overflow-menu .danger{color:#a44755!important}
.pw-overflow-menu .danger:hover{background:#f8e9eb!important;color:#8d3342!important}
.pw-menu-sep{height:1px;margin:4px 5px;background:#e4deeb}
.pw-overflow-menu.folder{min-width:190px}

.pw-overview-grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(300px,.85fr);gap:12px}
.pw-overview-card,.pw-section{border:1px solid #dcd6e8;border-radius:14px;background:#fcfafe;box-shadow:0 7px 22px rgba(57,46,91,.035)}
.pw-single-gallery{display:grid;grid-template-columns:200px minmax(0,1fr);align-items:stretch;gap:20px;padding:14px;border:1px solid #e0d9eb;border-radius:14px;background:#faf8fe}
.pw-single-cover{min-height:162px;overflow:hidden;border-radius:10px;border:1px solid #dfd7ee;background:linear-gradient(145deg,#eee9f8,#e7e4f2);display:grid;place-items:center;color:#8a7dae}
.pw-single-cover img{width:100%;height:100%;object-fit:cover}
.pw-single-copy{min-width:0;display:flex;flex-direction:column;justify-content:center;gap:8px}
.pw-single-copy>span{font-size:10px;font-weight:800;letter-spacing:.12em;color:#786a9e}
.pw-single-copy h3{font-size:19px;margin:0;color:#2b3047}
.pw-single-copy p{font-size:12px;color:#777d93;margin:0}
.pw-single-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.pw-single-actions button{display:inline-flex;align-items:center;gap:6px;min-height:37px}
@media(max-width:640px){.pw-single-gallery{grid-template-columns:1fr;gap:14px}.pw-single-cover{min-height:190px}.pw-single-actions button{flex:1;justify-content:center}}
.pw-overview-card{padding:15px}
.pw-project-summary{display:grid;grid-template-columns:170px minmax(0,1fr);gap:16px;align-items:stretch}
.pw-summary-cover{position:relative;min-height:118px;border:1px solid #ddd6e8;border-radius:var(--ft-radius-card);overflow:hidden;background:#eeeaf5;display:grid;place-items:center;color:#898c9e;font-size:var(--ft-font-xs)}
.pw-summary-cover img{width:100%;height:100%;object-fit:cover}
.pw-summary-copy{align-self:center;min-width:0}
.pw-summary-copy>span,.pw-card-head span,.pw-section-head span,.pw-config-card>span,.pw-modal-head span{font-size:var(--ft-font-xs);text-transform:uppercase;letter-spacing:.14em;font-weight:800;color:#777096}
.pw-summary-copy h2,.pw-card-head h2{margin:5px 0 5px;font-size:18px;letter-spacing:-.25px}
.pw-summary-copy>p,.pw-client-link-card>p{margin:0;color:#7b8093;font-size:var(--ft-font-sm);line-height:1.5}
.pw-summary-meta{display:flex;gap:6px;flex-wrap:wrap;margin-top:11px}
.pw-summary-meta span{padding:4px 6px;border-radius:999px;background:#f0ecf6;color:#70758a;font-size:var(--ft-font-xs);font-weight:700}
.pw-link-button{display:inline-flex;align-items:center;gap:5px;min-height:0!important;margin-top:12px;padding:0!important;border:0!important;background:transparent!important;color:#5d5290!important}
.pw-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.pw-card-head img{width:54px;height:54px;flex:none;padding:4px;border:1px solid #e0d9eb;border-radius:var(--ft-radius-control);background:#fff}
.pw-share{display:flex;gap:6px;margin-top:13px}
.pw-share code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:9px;border:1px solid #ddd6e9;border-radius:var(--ft-radius-control);background:#f4f0f8;color:#656a7f;font-size:var(--ft-font-xs)}
.pw-share button{min-height:34px!important}
.pw-client-link-card>p{margin-top:9px}
.pw-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px}
.pw-metrics button{display:grid;justify-items:start;gap:2px;padding:12px 13px;border:1px solid #ded8e9;border-radius:var(--ft-radius-card);background:rgba(250,248,253,.82);color:#30354b;text-align:left;cursor:pointer;transition:border-color .16s,background .16s,transform .16s}
.pw-metrics button:hover{transform:translateY(-1px);border-color:#c9bfdd;background:#fcfbfe}
.pw-metrics strong{font-size:20px;letter-spacing:-.35px}
.pw-metrics span{font-size:var(--ft-font-xs);font-weight:800;color:#555b71}
.pw-metrics small{font-size:var(--ft-font-xs);color:#8a8d9e}

.pw-section{padding:18px}
.pw-section-head{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;margin-bottom:15px}
.pw-section-head h2{margin:5px 0 4px;font-size:17px;letter-spacing:-.2px}
.pw-section-head p{margin:0;color:#7b7f92;font-size:var(--ft-font-sm)}
.pw-head-buttons{display:flex;gap:6px}
.pw-folder-summary{display:flex;align-items:center;gap:8px}
.pw-folder-summary small{color:#7d8193;font-size:var(--ft-font-xs);white-space:nowrap}
.pw-folder-list{display:grid;gap:7px}
.pw-folder{position:relative;display:grid;grid-template-columns:58px minmax(180px,1fr) auto auto;gap:10px;align-items:center;padding:9px 10px;border:1px solid #e0dae9;border-radius:10px;background:#fcfbfe;transition:opacity .16s,border-color .16s,box-shadow .16s,transform .16s}
.pw-folder:hover{border-color:#cec5df}
.pw-folder.hidden{background:#f7f4f9;border-style:dashed;opacity:.76}
.pw-folder.dragging{opacity:.48;border-color:#a99ccb;box-shadow:0 10px 26px rgba(57,46,91,.11);transform:scale(.995)}
.pw-folder-cover{position:relative;width:56px;height:42px;overflow:hidden;border:1px solid #ddd6e8;border-radius:var(--ft-radius-control);background:#f0ecf6;color:#fff;cursor:pointer;padding:0;font:inherit;text-align:left}
.pw-folder-cover img{display:block;width:100%;height:100%;object-fit:cover}
.pw-folder-cover-empty{display:grid;place-items:center;position:absolute;inset:0;display:grid;place-items:center;color:#aaa4b7;font-size:16px}
.pw-folder-cover-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(12,12,25,.02),rgba(12,12,25,.42))}
.pw-folder-cover b{position:absolute;right:5px;bottom:4px;z-index:2;padding:2px 4px;border-radius:999px;background:rgba(20,20,35,.58);color:#fff;font-size:var(--ft-font-xs);letter-spacing:.04em;backdrop-filter:blur(5px)}
.pw-folder-cover .pw-drag{display:grid;place-items:center;position:absolute;left:5px;bottom:5px;z-index:2;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.45)}
.pw-drag{font-size:13px;letter-spacing:-3px;transform:rotate(90deg);opacity:.78;cursor:grab}.pw-drag:active{cursor:grabbing}
.pw-folder-copy{min-width:0}
.pw-folder-title{display:flex;align-items:center;gap:6px;min-width:0}
.pw-folder-copy strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--ft-font-sm)}
.pw-folder-copy p{margin:3px 0 0;color:#818598;font-size:var(--ft-font-xs)}
.pw-visibility{flex:none;padding:3px 6px;border:1px solid;border-radius:999px;font-size:var(--ft-font-xs);font-weight:800}
.pw-visibility.published{color:var(--ft-success);border-color:#c9e4d5;background:#edf7f2}
.pw-visibility.hidden{color:#79758a;border-color:#d8d2df;background:#efebf2}
.pw-folder-edit{display:flex;align-items:center;gap:5px}
.pw-folder-edit input{min-width:0;flex:1;height:32px;box-sizing:border-box;border:1px solid #cfc6df;border-radius:var(--ft-radius-control);padding:0 9px;background:#fff;color:#30354a;font-size:var(--ft-font-sm);font-weight:700;font-family:inherit;outline:none}
.pw-folder-edit input:focus{border-color:#9f90cb;box-shadow:0 0 0 3px rgba(95,78,164,.09)}
.pw-folder-edit button{min-height:32px!important}
.pw-folder-edit .save{border-color:#c6bce0!important;background:#eee8f7!important;color:var(--ft-accent-ink)!important}
.pw-folder-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px}
.pw-folder-primary{min-height:32px!important;border-color:#cbc0e2!important;background:#f1ecf8!important;color:var(--ft-accent-ink)!important}
.pw-pill{display:inline-flex;padding:4px 7px;border:1px solid;border-radius:999px;font-size:var(--ft-font-xs);font-weight:800;white-space:nowrap}
.pw-pill.active{color:#97702d;background:#fbf2db;border-color:#e8d4a0}
.pw-pill.prep{color:#527a9a;background:#eaf4fb;border-color:#c9dfee}
.pw-pill.done{color:var(--ft-success);background:#e9f5ef;border-color:#c9e4d5}
.pw-empty{padding:38px 16px;text-align:center;color:#7a7f92;font-size:var(--ft-font-sm)}
.pw-empty strong{display:block;color:#33384d;font-size:14px}
.pw-empty p{margin:6px 0 12px}
.pw-selection,.pw-delivery-list article,.pw-sales-list article{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:12px 2px;border-bottom:1px solid #e5dfeb}
.pw-selection:last-child,.pw-delivery-list article:last-child,.pw-sales-list article:last-child{border-bottom:0}
.pw-selection strong,.pw-delivery-list strong,.pw-sales-list strong{font-size:var(--ft-font-sm)}
.pw-selection-actions{display:flex;align-items:center;gap:7px}
.pw-selection p,.pw-delivery-list p,.pw-sales-list p{margin:3px 0 0;color:#818598;font-size:var(--ft-font-xs)}
.pw-timeline article{display:grid;grid-template-columns:13px 1fr auto;gap:9px;align-items:center;padding:11px 0;border-bottom:1px solid #e5dfeb}
.pw-timeline i{width:7px;height:7px;border-radius:50%;background:#1d4ed8;box-shadow:0 0 0 3px #ebe5f5}
.pw-timeline strong{font-size:var(--ft-font-sm)}
.pw-timeline p{margin:3px 0 0;color:#7b7f91;font-size:var(--ft-font-xs)}
.pw-timeline time{font-size:var(--ft-font-xs);color:#8a8d9e}

.pw-config-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:start}
.pw-config-column{display:flex;flex-direction:column;gap:14px;min-width:0}
.pw-config-column>.pw-config-card{width:100%;box-sizing:border-box;min-width:0}
.pw-config-card{padding:15px;border:1px solid #e0dae9;border-radius:var(--ft-radius-card);background:#f8f5fb}
.pw-config-card h3{margin:5px 0 12px;font-size:14px}
.pw-field{display:grid;gap:5px;margin:9px 0;color:#62677d;font-size:var(--ft-font-xs);font-weight:700}
.pw-field small{font-weight:500;color:#9092a2}
.pw-field input:not([type=range]),.pw-field select,.pw-field textarea{width:100%;box-sizing:border-box;min-height:36px;padding:0 9px;border:1px solid #d6cfe3;border-radius:var(--ft-radius-control);background:#fff;color:#33384d;outline:none}
.pw-field textarea{min-height:66px;padding:9px;resize:vertical}
.pw-field input[type=range]{width:100%}
.pw-toggle{display:flex;align-items:center;gap:8px;margin:9px 0;cursor:pointer}
.pw-toggle input{display:none}
.pw-toggle span{width:32px;height:18px;border-radius:999px;background:#cec8d9;position:relative}
.pw-toggle span:after{content:"";position:absolute;width:14px;height:14px;left:2px;top:2px;border-radius:50%;background:#fff;transition:.15s}
.pw-toggle input:checked+span{background:#1d4ed8}
.pw-toggle input:checked+span:after{transform:translateX(14px)}
.pw-toggle b{font-size:10px}
.pw-toggle.disabled{opacity:.45}
.pw-note{color:var(--ft-text-muted);font-size:var(--ft-font-xs);line-height:1.5}.pw-note.commercial-warning{padding:8px 9px;border:1px solid #ead9b8;border-radius:var(--ft-radius-control);background:#fff8e9;color:#7d6537}
.danger-lite{color:#a24e5c!important}
.pw-save{margin-top:14px;min-width:220px}
.pw-cover-config{display:flex;align-items:center;gap:9px;margin-top:11px}
.pw-cover-config>div{width:70px;height:49px;border:1px solid #ddd6e8;border-radius:var(--ft-radius-control);overflow:hidden;background:#eeeaf5;display:grid;place-items:center;color:#898c9e;font-size:var(--ft-font-xs)}
.pw-cover-config img{width:100%;height:100%;object-fit:cover}
.pw-danger-zone{display:flex;align-items:center;justify-content:space-between;gap:22px;margin-top:22px;padding:16px 17px;border:1px solid #e7c6cb;border-radius:var(--ft-radius-card);background:#fbf3f4}
.pw-danger-zone>div{min-width:0}
.pw-danger-zone span{display:block;color:#a24e5c;font-size:var(--ft-font-xs);font-weight:800;letter-spacing:.14em}
.pw-danger-zone h3{margin:5px 0 4px;color:#6f2f39;font-size:13px}
.pw-danger-zone p{max-width:700px;margin:0;color:#8b6268;font-size:var(--ft-font-xs);line-height:1.55}
.pw-danger-zone button,.pw-delete-project{flex:none;min-height:36px;border:1px solid #c7707c!important;border-radius:var(--ft-radius-control);background:#b4232f!important;color:#fff!important;padding:0 12px;font-size:var(--ft-font-sm);font-weight:700;font-family:inherit;cursor:pointer}
.pw-danger-zone button:hover,.pw-delete-project:hover:not(:disabled){background:#9f1f2a!important}
.pw-delete-project:disabled{opacity:.45;cursor:not-allowed}
.pw-danger-modal{border-color:#e1bcc2}
.pw-danger-summary{display:grid;gap:4px;padding:11px 12px;border:1px solid #ead1d5;border-radius:var(--ft-radius-control);background:#fbf3f4}
.pw-danger-summary strong{color:#71343d;font-size:var(--ft-font-sm)}
.pw-danger-summary span{color:#8d6970;font-size:var(--ft-font-xs);line-height:1.45}
.pw-confirm-field b{color:#71343d}
.pw-sales-summary{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}
.pw-sales-summary div{padding:13px;border:1px solid #e0dae9;border-radius:10px;background:#f8f5fb}
.pw-sales-summary span{display:block;color:#85889a;font-size:var(--ft-font-xs)}
.pw-sales-summary strong{display:block;margin-top:4px;font-size:17px}
.pw-sales-list article>div:last-child{display:grid;justify-items:end;gap:3px}
.pw-sales-note{margin:10px 0 0;color:#818598;font-size:var(--ft-font-xs)}
.pw-sales-list article span{font-size:var(--ft-font-xs);text-transform:uppercase}
.sale-pago{color:#347252}.sale-pendente{color:#8b6d24}.sale-falhou,.sale-cancelado{color:#a2505b}

.pw-modal{position:fixed;inset:0;z-index:130;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(20,18,31,.58);backdrop-filter:blur(8px)}
.pw-modal-card{width:min(500px,100%);max-height:88vh;overflow:auto;box-sizing:border-box;padding:19px;border:1px solid #d8d1e7;border-radius:14px;background:var(--ft-surface);box-shadow:0 28px 80px rgba(31,25,53,.26)}
.pw-modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;padding-bottom:12px;margin-bottom:12px;border-bottom:1px solid #e3deeb}
.pw-modal-head h2{margin:5px 0 3px;font-size:18px}
.pw-modal-head p{margin:0;color:var(--ft-text-muted);font-size:10px;line-height:1.5}
.pw-modal-head>button{width:32px;height:32px;border:1px solid var(--ft-border);border-radius:50%;background:var(--ft-surface-muted);color:#656b82;font-size:19px;cursor:pointer}
.pw-modal-actions{display:flex;justify-content:flex-end;gap:7px;margin-top:16px}
.pw-cover-modal{width:min(780px,100%)}
.pw-cover-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
.pw-cover-grid button{position:relative;aspect-ratio:1;border:2px solid transparent;border-radius:var(--ft-radius-control);overflow:hidden;padding:0;background:linear-gradient(135deg,var(--ft-surface-muted),#eeeaf5);cursor:pointer}
.pw-cover-grid button:hover{border-color:#1d4ed8}
.pw-cover-grid img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pw-cover-grid span{position:absolute;left:0;right:0;bottom:0;padding:15px 5px 5px;background:linear-gradient(transparent,rgba(10,10,20,.7));color:#fff;font-size:var(--ft-font-xs);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

@media(max-width:1120px){
 .pw-overview-grid{grid-template-columns:1fr}
 .pw-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
 .pw-folder{grid-template-columns:58px minmax(0,1fr) auto}
 .pw-folder-actions{grid-column:2/-1;justify-content:flex-end}
}
@media(max-width:720px){
 .pw-shell{box-sizing:border-box;width:100%;min-width:0;padding:76px 14px 56px}
 .pw-head{align-items:flex-start;flex-direction:column;gap:14px}
 .pw-head h1{white-space:normal;font-size:24px}
 .pw-head-actions{width:100%;justify-content:flex-end}
 .pw-head-actions>.primary{flex:1}
 .pw-tabs{gap:16px}
 .pw-overview-grid{grid-template-columns:minmax(0,1fr);min-width:0}
 .pw-overview-card,.pw-project-summary,.pw-summary-copy{min-width:0;max-width:100%;box-sizing:border-box}
 .pw-project-summary{grid-template-columns:minmax(0,1fr);gap:14px}
 .pw-summary-cover{display:block;box-sizing:border-box;width:100%;max-width:100%;height:clamp(190px,55vw,270px);min-height:0;overflow:hidden}
 .pw-summary-cover img{display:block;width:100%;height:100%;object-fit:cover;object-position:center}
 .pw-summary-copy{overflow-wrap:anywhere}
 .pw-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
 .pw-section{padding:14px}
 .pw-section-head{align-items:flex-start;flex-direction:column}
 .pw-folder-summary{width:100%;justify-content:space-between}
 .pw-folder{grid-template-columns:58px minmax(0,1fr)}
 .pw-folder>.pw-pill{grid-column:2}
 .pw-folder-actions{grid-column:1/-1;justify-content:flex-end;padding-top:7px;border-top:1px solid #ebe5f0}
 .pw-folder-primary{flex:1;max-width:220px}
 .pw-folder-edit{align-items:stretch;flex-wrap:wrap}
 .pw-folder-edit input{flex-basis:100%}
 .pw-head-buttons{width:100%}
 .pw-head-buttons button{flex:1}
 .pw-selection,.pw-delivery-list article{align-items:flex-start;flex-direction:column}
 .pw-selection-actions{width:100%;justify-content:space-between}
 .pw-timeline article{grid-template-columns:12px 1fr}
 .pw-timeline time{grid-column:2}
 .pw-config-grid{grid-template-columns:minmax(0,1fr);gap:12px}
 .pw-config-column{gap:12px}
 .pw-config-identity{order:1}

 .pw-config-proof{order:3}
 .pw-config-downloads{order:4}
 .pw-config-protection{order:5}
 .pw-config-extras{order:6}
 .pw-sales-summary{grid-template-columns:1fr}
 .pw-danger-zone{align-items:stretch;flex-direction:column}
 .pw-danger-zone button{width:100%}
 .pw-cover-grid{grid-template-columns:repeat(3,1fr)}
 .pw-overflow-menu.project{right:0}
}
@media(max-width:430px){
 .pw-status span:nth-last-child(-n+2){display:none}
 .pw-metrics{grid-template-columns:1fr 1fr}
 .pw-card-head img{width:48px;height:48px}
 .pw-share{align-items:stretch;flex-direction:column}
 .pw-share button{width:100%}
 .pw-tabs{gap:14px}
 .pw-folder-actions{align-items:stretch;flex-wrap:wrap}
 .pw-folder-primary{max-width:none}
}
`;
