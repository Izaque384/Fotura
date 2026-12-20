"use client";

import {PanelLoading} from "../components/PanelKit";
import {salvarOrdemEnvio} from "../../lib/save-upload-order";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "../../lib/supabase-client";
import { ImageIcon } from "../components/FoturaIcons";
import MenuFotografo from "../MenuFotografo";
import * as tus from "tus-js-client";
import { runUploadQueue,waitForNetwork } from "../../lib/upload-queue";
import { allowsRawProof, rawExtensions, rawPreview, isRaw } from "../../lib/raw-preview";
import { ACCEPT_FOTOS, mesclarArquivosSelecionados, validarArquivo } from "../../lib/upload-validation";
import { registrarEventoProduto } from "../../lib/product-analytics";
import { publicProjectRef } from "../../lib/project-links";
import { gerarMiniaturaComMetadata } from "../../lib/client-image";
import { registrarMetadadosFotos, type FotoMetadataInput } from "../../lib/photo-metadata-client";
import { r2PilotAvailable, enviarFotoR2Piloto } from "../../lib/r2-photo-upload-client";
import { explicarFalhaUpload } from "../../lib/upload-failure";

type Cliente = { id:string; nome:string; email:string|null; telefone:string|null };
type ArquivoRejeitado = { nome:string; motivo:string };
type ProtecaoUpload = { permitido:boolean; reiniciaEm:string|null };
type FileHandleLeve = { getFile(): Promise<File> };
type JanelaComSeletorNativo = Window & {
 showOpenFilePicker?: (opcoes:{multiple?:boolean;excludeAcceptAllOption?:boolean;types?:Array<{description?:string;accept:Record<string,string[]>}>})=>Promise<FileHandleLeve[]>;
};

function gerarSlug(texto:string){return texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")}
function endpointTus(){const base=process.env.NEXT_PUBLIC_SUPABASE_URL;if(!base)throw new Error("Supabase não configurado");const ref=new URL(base).hostname.split(".")[0];return `https://${ref}.storage.supabase.co/storage/v1/upload/resumable`}

function UploadContent(){
 const router=useRouter(),searchParams=useSearchParams(),supabase=useMemo(()=>createClient(),[]),inputRef=useRef<HTMLInputElement>(null);
 const galeriaFixa=searchParams.get("galeria"),projetoInicial=searchParams.get("projeto"),clienteInicial=searchParams.get("cliente");
 const[carregando,setCarregando]=useState(true),[enviando,setEnviando]=useState(false),[mensagem,setMensagem]=useState(""),[erro,setErro]=useState(false),[arquivos,setArquivos]=useState<File[]>([]),[arquivosRejeitados,setArquivosRejeitados]=useState<ArquivoRejeitado[]>([]),[nomeGaleria,setNomeGaleria]=useState(""),[tituloTravado,setTituloTravado]=useState(""),[link,setLink]=useState(""),[galeriaDestinoId,setGaleriaDestinoId]=useState<string|null>(galeriaFixa),[galeriaInvalida,setGaleriaInvalida]=useState(false),[processadas,setProcessadas]=useState(0),[totalEnvio,setTotalEnvio]=useState(0);
 const[clientes,setClientes]=useState<Cliente[]>([]),[clienteId,setClienteId]=useState(""),[novoCliente,setNovoCliente]=useState(false),[clienteNome,setClienteNome]=useState(""),[clienteEmail,setClienteEmail]=useState(""),[clienteTelefone,setClienteTelefone]=useState(""),[online,setOnline]=useState(true),[arrastandoArquivos,setArrastandoArquivos]=useState(false),[projetoId,setProjetoId]=useState(""),[projetoRef,setProjetoRef]=useState(""),[projetoNome,setProjetoNome]=useState("");
 const [aceitaRaw,setAceitaRaw]=useState(false);
 const [preparando,setPreparando]=useState("");
 const preparandoRef=useRef(false);
 const seletorAberto=useRef(false);
 const nomesStorage=useRef<Map<File,string>>(new Map());
 useEffect(()=>{let ativo=true;(async()=>{if(!galeriaFixa){router.replace("/dashboard/projetos");return}const{data}=await supabase.auth.getUser();if(!data.user){router.replace("/login");return}const uid=data.user.id;const{data:cs}=await supabase.from("clientes").select("id,nome,email,telefone").eq("user_id",uid).order("nome");const listaClientes=(cs??[]) as Cliente[];if(ativo)setClientes(listaClientes);const{data:g}=await supabase.from("galerias").select("titulo,cliente_id,projeto_id,prova,etapa").eq("id",galeriaFixa).eq("user_id",uid).maybeSingle();if(!ativo)return;if(!g||!g.projeto_id||(projetoInicial&&g.projeto_id!==projetoInicial)){setGaleriaInvalida(true);setErro(true);setMensagem("Esta galeria não pertence a um projeto válido.");setCarregando(false);return}const{data:p}=await supabase.from("galeria_projetos").select("id,nome,slug").eq("id",g.projeto_id).eq("user_id",uid).maybeSingle();if(!ativo)return;if(!p){setGaleriaInvalida(true);setErro(true);setMensagem("O projeto desta galeria não foi encontrado.");setCarregando(false);return}setAceitaRaw(allowsRawProof(g));setTituloTravado(g.titulo||"Galeria");setClienteId((g.cliente_id as string|null)??"");setProjetoId(String(p.id));setProjetoNome(String(p.nome||"Projeto"));setProjetoRef(publicProjectRef(String(p.slug||"projeto"),String(p.id)));setCarregando(false)})();return()=>{ativo=false}},[router,supabase,galeriaFixa,projetoInicial]);
 useEffect(()=>{const sair=(e:BeforeUnloadEvent)=>{if(!envioEmCurso.current&&!preparandoRef.current)return;e.preventDefault();e.returnValue=""};window.addEventListener("beforeunload",sair);return()=>window.removeEventListener("beforeunload",sair)},[enviando]);
 useEffect(()=>{const atualizar=()=>setOnline(navigator.onLine);atualizar();window.addEventListener("online",atualizar);window.addEventListener("offline",atualizar);return()=>{window.removeEventListener("online",atualizar);window.removeEventListener("offline",atualizar)}},[]);
 function mensagemUsoJusto(reiniciaEm:string|null){const quando=reiniciaEm?new Intl.DateTimeFormat("pt-BR",{dateStyle:"long"}).format(new Date(reiniciaEm)):"o próximo ciclo mensal";return `Seu volume de envios ficou excepcionalmente alto neste mês. Por proteção de uso justo, novos uploads estão temporariamente pausados até ${quando}. Se este volume fizer parte do seu trabalho normal, entre em contato com o suporte.`}
 async function verificarUsoJusto(bytes:number):Promise<ProtecaoUpload|null>{try{const{data:{session}}=await supabase.auth.getSession();if(!session?.access_token)return null;const resposta=await fetch("/api/billing/upload-check",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({bytes})});if(!resposta.ok)return null;const dados=await resposta.json() as ProtecaoUpload;if(typeof dados.permitido!=="boolean")return null;return{permitido:dados.permitido,reiniciaEm:dados.reiniciaEm??null}}catch{return null}}
 async function adicionarArquivos(lista:FileList|File[]|null){
  if(preparandoRef.current||enviando)return;
  const selecionados=mesclarArquivosSelecionados([],Array.from(lista??[])).arquivos,validos:File[]=[],rejeitados:ArquivoRejeitado[]=[];
  preparandoRef.current=true;
  try{
  for(const [index,entrada] of selecionados.entries()){
   let arquivo=entrada;
   if(isRaw(entrada.name)){
    if(!aceitaRaw){rejeitados.push({nome:entrada.name,motivo:"RAW disponível somente em galerias de seleção."});continue}
    setPreparando(`Preparando prévias · ${index+1} de ${selecionados.length}`);
    try{arquivo=await rawPreview(entrada)}
    catch(error){
      rejeitados.push({nome:entrada.name,motivo:error instanceof Error?error.message:"Não foi possível abrir o RAW."});
      continue;
    }
   }
   const motivo=validarArquivo(arquivo);
   if(motivo)rejeitados.push({nome:arquivo.name,motivo});else validos.push(arquivo);
  }
  }finally{preparandoRef.current=false;setPreparando("")}
  const mesclados=mesclarArquivosSelecionados(arquivos,validos);
  setArquivos(mesclados.arquivos);
  if(rejeitados.length)setArquivosRejeitados(prev=>[...prev,...rejeitados]);
  setProcessadas(0);setTotalEnvio(0);setLink("");setErro(false);
  if(mesclados.duplicados.length){
   const partes:string[]=[];
   if(mesclados.duplicados.length)partes.push(`${mesclados.duplicados.length} foto${mesclados.duplicados.length===1?"":"s"} já estava${mesclados.duplicados.length===1?"":"m"} na seleção`);
   setMensagem(partes.join(" · ")+".");
  }else setMensagem("");
 }
 function limparSelecao(){
  if(enviando)return;setArquivos([]);setArquivosRejeitados([]);nomesStorage.current.clear();setProcessadas(0);setTotalEnvio(0);setLink("");setMensagem("");setErro(false);
 }
 async function abrirSeletorFotos(){
  if(enviando||galeriaInvalida||seletorAberto.current)return;
  const seletor=(window as JanelaComSeletorNativo).showOpenFilePicker;
  if(seletor){
   seletorAberto.current=true;
   try{
    const handles=await seletor.call(window,{multiple:true,excludeAcceptAllOption:true,types:[{description:"Fotos",accept:{"image/jpeg":[".jpg",".jpeg"],"image/png":[".png"],"image/webp":[".webp"],...(aceitaRaw?{"application/octet-stream":rawExtensions}:{})}}]});
    const escolhidos:File[]=[];
    for(let i=0;i<handles.length;i+=32)
      escolhidos.push(...await Promise.all(handles.slice(i,i+32).map(handle=>handle.getFile())));
    adicionarArquivos(escolhidos);
    return;
   }catch(error){
    if(error instanceof DOMException&&error.name==="AbortError")return;
    setErro(true);setMensagem("Não foi possível abrir as fotos. Tente novamente.");
    return;
   }finally{seletorAberto.current=false}
  }
  inputRef.current?.click();
 }
 async function enviarOriginalResumivel(arquivo:File,caminho:string,onProgress:(bytes:number)=>void){const{data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw new Error("Sessão expirada");return new Promise<void>((resolve,reject)=>{let terminou=false;const upload=new tus.Upload(arquivo,{endpoint:endpointTus(),retryDelays:[0,1000,3000,5000,10000],headers:{authorization:`Bearer ${session.access_token}`},uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,chunkSize:6*1024*1024,metadata:{bucketName:"fotos",objectName:caminho,contentType:arquivo.type,cacheControl:"31536000"},fingerprint:async()=>`fotura-${caminho}-${arquivo.size}-${arquivo.lastModified}`,onProgress:(bytes)=>onProgress(bytes),onError:(e)=>{if(!terminou){terminou=true;reject(e)}},onSuccess:()=>{if(!terminou){terminou=true;resolve()}}});upload.findPreviousUploads().then(prev=>{if(prev.length)upload.resumeFromPreviousUpload(prev[0]);upload.start()}).catch(reject)})}
 async function enviarThumb(caminho:string,thumb:Blob){for(let tentativa=0;tentativa<2;tentativa++){const{error}=await supabase.storage.from("fotos").upload(caminho,thumb,{contentType:"image/jpeg",cacheControl:"31536000"});if(!error)return true;if(tentativa===0)await new Promise(r=>setTimeout(r,500))}return false}
 const envioEmCurso=useRef(false);
 const progresso=totalEnvio?Math.floor(100*processadas/totalEnvio):0;
 useEffect(()=>{
   const confirmar=()=>!envioEmCurso.current||window.confirm("O envio ainda está em andamento. Sair pode interrompê-lo. Deseja sair?");
   function clique(e:MouseEvent){
     if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&e.target instanceof Element && e.target.closest('a[href]:not([target="_blank"]), .studio-navigation nav button, .sn-brand, .sn-admin, #sn-options button') && !confirmar()){
       e.preventDefault();e.stopImmediatePropagation();
     }
   }
   document.addEventListener("click",clique,true);
   return ()=>document.removeEventListener("click",clique,true);
 },[]);
 useEffect(()=>{
   if(!enviando)return;
   const url=location.href;
   const marcar=()=>history.pushState({...history.state,foturaEnvio:true},"",url);
   marcar();
   function voltar(e:PopStateEvent){
     if(!envioEmCurso.current||location.href!==url||e.state?.foturaEnvio)return;
     e.stopImmediatePropagation();
     if(window.confirm("Voltar pode interromper o envio das fotos. Deseja sair?"))history.back();
     else marcar();
   }
   window.addEventListener("popstate",voltar,true);
   return ()=>{
     window.removeEventListener("popstate",voltar,true);
     if(!envioEmCurso.current&&history.state?.foturaEnvio&&location.href===url)history.back();
   };
 },[enviando]);
 async function enviarFotos(){
   if(preparandoRef.current||envioEmCurso.current)return;
   envioEmCurso.current=true;
   setEnviando(true);setTotalEnvio(0);setProcessadas(0);
   try{await executarEnvio()}catch{setErro(true);setMensagem("Envio interrompido. Confira as fotos no projeto antes de tentar novamente.")}finally{envioEmCurso.current=false;setEnviando(false)}
 }
 async function executarEnvio(){setErro(false);setLink("");setMensagem("");if(galeriaInvalida||!galeriaDestinoId||!projetoId){setErro(true);setMensagem("Não é possível enviar fotos para esta galeria.");return}if(!arquivos.length){setErro(true);setMensagem("Escolha pelo menos uma foto válida.");return}const{data:u}=await supabase.auth.getUser();if(!u.user){router.replace("/login");return}const uid=u.user.id,revalidacao=arquivos.map(a=>({arquivo:a,motivo:validarArquivo(a)})),invalidos=revalidacao.filter(x=>x.motivo);if(invalidos.length){setArquivos(revalidacao.filter(x=>!x.motivo).map(x=>x.arquivo));setArquivosRejeitados(prev=>[...prev,...invalidos.map(x=>({nome:x.arquivo.name,motivo:x.motivo!}))]);setErro(true);setMensagem("Algumas fotos deixaram de ser válidas. Revise a seleção antes de enviar.");return}const protecaoInicial=await verificarUsoJusto(arquivos.reduce((acc,a)=>acc+a.size,0));if(!protecaoInicial){setErro(true);setMensagem("Não foi possível validar a sessão e a franquia de envio. Tente novamente.");return}if(!protecaoInicial.permitido){setErro(true);setMensagem(mensagemUsoJusto(protecaoInicial.reiniciaEm));return}const{data:analyticsAuth}=await supabase.auth.getSession();const analyticsToken=analyticsAuth.session?.access_token;if(!analyticsToken){setErro(true);setMensagem("Sua sessão expirou. Entre novamente antes de enviar fotografias.");return}let usarPilotoR2=false;try{usarPilotoR2=await r2PilotAvailable()}catch{setErro(true);setMensagem("Não foi possível verificar o armazenamento. Nenhuma foto foi enviada.");return}registrarEventoProduto("gallery_upload_started",{token:analyticsToken,rota:"/upload",entidade:"galeria",entidadeId:galeriaDestinoId??undefined,detalhes:{fotos:arquivos.length,modo:galeriaDestinoId?"adicionar":"nova"}});let galeriaId=galeriaDestinoId,galeriaCriadaAgora=false,clienteCriadoAgora:string|null=null;if(!galeriaId){const t=nomeGaleria.trim();if(!t){setErro(true);setMensagem("Dê um nome pra galeria.");return}const novoNome=novoCliente?clienteNome.trim():"";if(novoCliente&&!novoNome){setErro(true);setMensagem("Informe o nome do novo cliente.");return}const{data:nova,error:e}=await supabase.rpc("criar_galeria_transacional",{p_slug:gerarSlug(t),p_titulo:t,p_cliente_id:novoCliente?null:(clienteId||null),p_cliente_nome:novoCliente?novoNome:null,p_cliente_email:novoCliente?(clienteEmail.trim()||null):null,p_cliente_telefone:novoCliente?(clienteTelefone.trim()||null):null}).single();const registro=nova as {galeria_id:string;cliente_id:string|null}|null;if(e||!registro){setErro(true);setMensagem("Não foi possível criar a galeria.");return}galeriaId=registro.galeria_id;galeriaCriadaAgora=true;clienteCriadoAgora=novoCliente?registro.cliente_id:null;setGaleriaDestinoId(galeriaId);setTituloTravado(t)}const{error:reativarErro}=await supabase.from("galerias").update({storage_limpo:false,storage_limpo_em:null}).eq("id",galeriaId).eq("user_id",uid);if(reativarErro){setErro(true);setMensagem("Não foi possível preparar a galeria para receber novas fotos.");return}const lista=[...arquivos];setEnviando(true);setProcessadas(0);setTotalEnvio(lista.length);const falhas:File[]=[],thumbFalhas:string[]=[],metadados:FotoMetadataInput[]=[];const motivosFalha=new Map<string,number>();let enviadas=0;let stopped="";
 const freshToken=async()=>{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token || session.user.id!==uid)throw new Error("Sessão expirada");
   return session.access_token;
 };
 await runUploadQueue(lista,async(arq,i)=>{if(stopped){falhas.push(arq);return}let nome=nomesStorage.current.get(arq);if(!nome){const limpo=arq.name.replace(/[^a-zA-Z0-9._-]/g,"_");const aid=typeof crypto!=="undefined"&&"randomUUID" in crypto?crypto.randomUUID():`${Date.now()}-${i}-${Math.random().toString(36).slice(2)}`;nome=`${aid}-${limpo}`;nomesStorage.current.set(arq,nome)}const caminho=uid+"/"+galeriaId+"/"+nome;
try{
  await waitForNetwork();
  if(usarPilotoR2){
    // In R2 mode, originals and thumbnails always use R2 regardless of size.
    const thumb=await gerarMiniaturaComMetadata(arq);
    if(!thumb)throw new Error("Não foi possível preparar uma miniatura.");
    const r2=await enviarFotoR2Piloto({
      token:freshToken,galeria:galeriaId!,variante:"principal",arquivo:arq,
      thumb:thumb.blob,largura:thumb.largura,altura:thumb.altura,
      progresso:()=>{},
    });
    nome=r2.nome;
    nomesStorage.current.set(arq,nome);


    metadados.push({
      nome,largura:thumb.largura,altura:thumb.altura,bytes:arq.size,
      mimeType:arq.type||null,thumbBytes:thumb.blob.size,
    });
  }else{
    await enviarOriginalResumivel(arq,caminho,()=>{});


    const thumb=await gerarMiniaturaComMetadata(arq);
    let thumbOk=false;
    if(thumb){thumbOk=await enviarThumb(uid+"/"+galeriaId+"/thumbs/"+nome,thumb.blob);if(!thumbOk)thumbFalhas.push(arq.name)}
    metadados.push({nome,largura:thumb?.largura??null,altura:thumb?.altura??null,
      bytes:arq.size,mimeType:arq.type||null,thumbBytes:thumbOk&&thumb?thumb.blob.size:null});
  }
  setProcessadas(++enviadas);
}catch(e){
 if(e instanceof Error && /Sessão expirada|limite de armazenamento|franquia mensal|limite temporário|não autorizado|sem conexão/i.test(e.message))stopped=e.message;
 falhas.push(arq);const motivo=explicarFalhaUpload(e);motivosFalha.set(motivo,(motivosFalha.get(motivo)??0)+1)}},async()=>{
   const batch=metadados.splice(0);
   // R2 stores metadata in the same transaction as the original.
   if(!usarPilotoR2 && batch.length)await registrarMetadadosFotos(await freshToken().catch(()=>""),galeriaId!,"principal",batch);
 },window.matchMedia("(max-width: 760px)").matches?2:3);
 const errosEnvio=new Set(falhas);
 const ordemSalva=await salvarOrdemEnvio(galeriaId!,"principal",lista.filter(f=>!errosEnvio.has(f)).map(f=>nomesStorage.current.get(f)!),freshToken);
 const protecaoFalhas=falhas.length?await verificarUsoJusto(falhas.reduce((acc,a)=>acc+a.size,0)):null;const resumoFalhas=[...motivosFalha.entries()].sort((a,b)=>b[1]-a[1]).slice(0,2).map(([motivo,qtd])=>`${motivo} (${qtd} foto${qtd===1?"":"s"})`).join(" ");if(enviadas===0){if(galeriaCriadaAgora&&galeriaId){const{error:rollbackError}=await supabase.rpc("desfazer_galeria_vazia",{p_galeria:galeriaId,p_cliente_id:clienteCriadoAgora});if(!rollbackError){setGaleriaDestinoId(null);setTituloTravado("");nomesStorage.current.clear();setErro(true);setMensagem(protecaoFalhas&&!protecaoFalhas.permitido?mensagemUsoJusto(protecaoFalhas.reiniciaEm):`Nenhuma foto foi enviada. ${resumoFalhas} A galeria vazia foi descartada; tente novamente.`);setEnviando(false);return}}setErro(true);setMensagem(protecaoFalhas&&!protecaoFalhas.permitido?mensagemUsoJusto(protecaoFalhas.reiniciaEm):`Nenhuma foto foi enviada. ${resumoFalhas} Os arquivos continuam selecionados para uma nova tentativa.`);setEnviando(false);return}const primeiraEnviada=lista.find(arq=>!falhas.includes(arq)),arquivoCapa=primeiraEnviada?nomesStorage.current.get(primeiraEnviada):null;if(projetoId&&arquivoCapa&&analyticsToken){void fetch("/api/projeto/workspace",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${analyticsToken}`},body:JSON.stringify({acao:"definir_capa_se_vazia",projetoId,pastaId:galeriaId,arquivo:arquivoCapa})}).catch(()=>{})}setLink(projetoRef?`${window.location.origin}/p/${projetoRef}`:"");setArquivos(falhas);setEnviando(false);if(galeriaCriadaAgora)registrarEventoProduto("gallery_created",{token:analyticsToken,rota:"/upload",entidade:"galeria",entidadeId:galeriaId,detalhes:{fotos:enviadas,modo:"nova"}});if(falhas.length){setErro(true);if(protecaoFalhas&&!protecaoFalhas.permitido){setMensagem(`${enviadas} foto(s) enviada(s). ${mensagemUsoJusto(protecaoFalhas.reiniciaEm)}`)}else{const amostra=falhas.slice(0,3).map(f=>f.name).join(", "),restante=falhas.length>3?` e mais ${falhas.length-3}`:"";setMensagem(`${enviadas} foto(s) enviada(s). ${falhas.length} falharam e ficaram prontas para tentar novamente: ${amostra}${restante}. ${resumoFalhas}`)}}else if(thumbFalhas.length){setErro(false);setMensagem(`${enviadas} foto(s) enviada(s) com sucesso. ${thumbFalhas.length} miniatura(s) não puderam ser geradas e ficarão sem prévia pública para evitar carregar o arquivo original.`)}else{setErro(false);setMensagem(`${enviadas} foto(s) enviada(s) com sucesso!`)}if(!ordemSalva)setMensagem(m=>m+" Não foi possível salvar a ordem de envio.")}
 if(carregando)return <div className="mf-shift"><MenuFotografo/><main style={{paddingTop:80}}><PanelLoading label="Carregando fotos"/></main></div>;
 const sucessoTotal=Boolean(link)&&!erro&&arquivos.length===0&&!enviando;
 return <div className="mf-shift up-page" data-studio="upload"><MenuFotografo/><style>{`.up-page{min-height:100vh;background:linear-gradient(180deg,var(--ft-bg-start),var(--ft-bg-end));display:flex;flex-direction:column}.up-wrap{flex:1;display:flex;align-items:center;justify-content:center;padding:24px}.up-card{background:var(--ft-surface);border-radius:16px;padding:34px;width:100%;max-width:500px;border:1px solid var(--ft-border)}.up-card-head{text-align:center;margin-bottom:24px}.up-card-head p{margin:0;color:var(--ft-text);font-size:18px;font-weight:600}.up-card-head strong{display:block;margin-top:7px;color:#4f556d;font-size:13px}.up-card-head span{display:block;margin-top:3px;color:#8a8da0;font-size:var(--ft-font-sm)}.up-label{font-size:13px;color:#5F657D;display:block;margin:0 0 6px}.up-input,.up-select{width:100%;padding:12px 14px;font-size:14px;border:1.5px solid var(--ft-border);border-radius:10px;background:var(--ft-surface-muted);color:var(--ft-text);outline:none;margin-bottom:16px;box-sizing:border-box}.up-client-head{display:flex;align-items:center;justify-content:space-between;gap:10px}.up-mini{border:0;background:none;color:var(--ft-accent-ink);font:600 12px inherit;cursor:pointer}.up-new{padding:14px;border:1px solid var(--ft-border);border-radius:var(--ft-radius-card);background:var(--ft-surface);margin-bottom:18px}.up-file{width:100%;display:flex;align-items:center;justify-content:center;gap:9px;padding:18px 13px;font:600 14px inherit;color:#555d76;cursor:pointer;background:#F5F2FA;border:1.5px dashed #CFC6E6;border-radius:var(--ft-radius-card);transition:border-color .16s,background .16s,transform .16s}.up-file:hover,.up-file.drag{border-color:#9F90CB;background:#F0EBF8}.up-file.drag{transform:scale(.995)}.up-file-status{font-size:12px;color:var(--ft-text-muted);text-align:center;margin:10px 0 12px}.up-file-status.tem{color:var(--ft-success)}.up-file-actions{display:flex;justify-content:center;margin:-4px 0 14px}.up-file-actions button{border:0;background:none;padding:0;color:#7b6fa4;font-size:var(--ft-font-sm);font-weight:600;font-family:inherit;cursor:pointer}.up-file-actions button:hover{text-decoration:underline}.up-rejected{margin:0 0 20px;padding:12px 14px;border:1px solid rgba(255,157,157,.25);border-radius:10px;background:rgba(255,157,157,.05)}.up-rejected p{font-size:12px;color:var(--ft-danger);margin:0 0 7px}.up-rejected ul{margin:0;padding-left:18px;color:var(--ft-text-muted);font-size:var(--ft-font-sm);line-height:1.5}.up-enviar,.up-concluir{width:100%;padding:15px;font:700 15px inherit;color:#fff;border:0;border-radius:var(--ft-radius-card);cursor:pointer;background:linear-gradient(90deg,var(--ft-brand-blue),var(--ft-brand-purple))}.up-enviar:disabled{opacity:.65;cursor:default}.up-success-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px}.up-concluir{margin:0}.up-open{width:100%;padding:14px;border:1px solid var(--ft-border);border-radius:var(--ft-radius-card);background:var(--ft-surface);color:var(--ft-text-secondary);font:700 13px inherit;cursor:pointer}.up-open:hover{background:#F0EBF7;border-color:#C8BEE0}.up-note{font-size:var(--ft-font-sm);color:#8A8CA1;margin:-8px 0 16px}.up-msg{font-size:13px;text-align:center;margin-top:16px}.up-network{margin:0 0 14px;padding:10px 12px;border:1px solid #E4C97F;border-radius:10px;background:#FFF8E7;color:#7C641C;font-size:var(--ft-font-sm);line-height:1.5}.up-progress{position:fixed;bottom:max(16px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:min(460px,92vw);background:var(--ft-surface);padding:16px;border:1px solid var(--ft-border);border-radius:16px;z-index:1000;box-sizing:border-box}.up-progress-head{display:flex;justify-content:space-between;gap:12px;font-size:var(--ft-font-sm);color:var(--ft-text-muted);margin-bottom:7px}.up-progress-track{height:7px;border-radius:999px;background:var(--ft-surface-muted);overflow:hidden;border:1px solid var(--ft-border)}.up-progress-fill{height:100%;background:linear-gradient(90deg,var(--ft-brand-blue),var(--ft-brand-purple));transition:width .2s ease}@media(max-width:640px){.up-wrap{padding:76px 14px 24px;align-items:flex-start}.up-card{padding:25px 20px}.up-success-actions{grid-template-columns:1fr}}`}</style><div className="up-wrap"><div className="up-card"><div className="up-card-head"><h1>Adicionar fotos</h1><strong>{tituloTravado}</strong>{projetoNome&&projetoNome.trim().toLocaleLowerCase("pt-BR")!==tituloTravado.trim().toLocaleLowerCase("pt-BR")&&<span>Projeto: {projetoNome}</span>}</div>{!galeriaDestinoId&&<><div className="up-client-head"><label className="up-label">Cliente <span style={{color:"#8A8CA1"}}>(opcional)</span></label><button className="up-mini" type="button" onClick={()=>setNovoCliente(v=>!v)}>{novoCliente?"Usar existente":"+ Cadastrar agora"}</button></div>{!novoCliente?<select className="up-select" value={clienteId} onChange={e=>setClienteId(e.target.value)}><option value="">Sem cliente vinculado</option>{clientes.map(c=><option value={c.id} key={c.id}>{c.nome}{c.email?` — ${c.email}`:""}</option>)}</select>:<div className="up-new"><label className="up-label">Nome do cliente</label><input className="up-input" value={clienteNome} onChange={e=>setClienteNome(e.target.value)} placeholder="Nome"/><label className="up-label">E-mail</label><input className="up-input" type="email" value={clienteEmail} onChange={e=>setClienteEmail(e.target.value)} placeholder="opcional"/><label className="up-label">Telefone</label><input className="up-input" value={clienteTelefone} onChange={e=>setClienteTelefone(e.target.value)} placeholder="opcional"/></div>}<p className="up-note">O cliente não precisa informar esses dados ao abrir o projeto. O vínculo é apenas para sua organização interna.</p></>}{!online&&<div className="up-network" role="status"><strong>Sem conexão.</strong> O upload continuará quando a conexão voltar.</div>}{!sucessoTotal&&<><label className="up-label">Fotos</label><input ref={inputRef} type="file" accept={aceitaRaw?[ACCEPT_FOTOS,...rawExtensions].join(","):ACCEPT_FOTOS} multiple onChange={e=>{adicionarArquivos(e.target.files);e.currentTarget.value=""}} style={{display:"none"}}/><button type="button" className={"up-file"+(arrastandoArquivos?" drag":"")} onClick={()=>void abrirSeletorFotos()} onDragEnter={e=>{e.preventDefault();if(!enviando)setArrastandoArquivos(true)}} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect="copy";if(!enviando)setArrastandoArquivos(true)}} onDragLeave={e=>{if(e.currentTarget===e.target)setArrastandoArquivos(false)}} onDrop={e=>{e.preventDefault();setArrastandoArquivos(false);if(!enviando&&!galeriaInvalida)adicionarArquivos(Array.from(e.dataTransfer.files))}} disabled={!!preparando||enviando||galeriaInvalida}><ImageIcon size={30}/><strong>{arquivos.length?"Adicionar mais fotos":"Selecionar fotos"}</strong><span>Ou arraste as fotos para cá</span>{aceitaRaw&&<span>RAW com prévia JPEG · Só a prévia será enviada para seleção.</span>}</button>{preparando&&<p role="status">{preparando}</p>}<p className={"up-file-status"+(arquivos.length?" tem":"")}>{arquivos.length?`${arquivos.length} foto${arquivos.length===1?"":"s"} selecionada${arquivos.length===1?"":"s"}`:"Nenhuma foto selecionada"}</p>{arquivos.length>0&&<div className="up-file-actions"><button type="button" onClick={limparSelecao} disabled={!!preparando||enviando}>Limpar seleção</button></div>}{arquivosRejeitados.length>0&&<div className="up-rejected"><p>{arquivosRejeitados.length} arquivo{arquivosRejeitados.length===1?" rejeitado":"s rejeitados"}.</p><ul>{arquivosRejeitados.slice(0,4).map((item,i)=><li key={`${item.nome}-${i}`}>{item.nome}: {item.motivo}</li>)}{arquivosRejeitados.length>4&&<li>e mais {arquivosRejeitados.length-4} arquivo(s)</li>}</ul></div>}{!enviando&&arquivos.length>0&&<ul className="up-note" style={{maxHeight:120,overflow:"auto",overflowWrap:"anywhere"}}>{arquivos.map((f,i)=><li key={i}>{f.name}</li>)}</ul>}<button className="up-enviar" onClick={enviarFotos} disabled={!!preparando||enviando||arquivos.length===0||galeriaInvalida}>{enviando?`Enviando… ${progresso}%`:link?`Tentar novamente ${arquivos.length} foto${arquivos.length===1?"":"s"}`:"Enviar fotos"}</button></>}{enviando&&<div className="up-progress" aria-live="polite"><div className="up-progress-head"><span>{totalEnvio?processadas+"/"+totalEnvio+" fotos enviadas":"Preparando envio…"}</span><span>{progresso}%</span></div><div className="up-progress-track"><div className="up-progress-fill" style={{width:`${progresso}%`}}/></div></div>}{mensagem&&<p role="status" ref={el=>{el?.scrollIntoView({block:"nearest"})}} className="up-msg" style={{color:erro?"var(--ft-danger)":"var(--ft-success)"}}>{mensagem}</p>}{sucessoTotal&&<div className="up-success-actions"><button className="up-open" type="button" onClick={()=>window.open(link,"_blank")}>Visualizar projeto</button><button className="up-concluir" type="button" onClick={()=>router.push(`/dashboard/projetos/${encodeURIComponent(projetoId)}?aba=pastas`)}>Voltar ao projeto</button></div>}</div></div></div>}

function GalleryUpload(){
 const params=useSearchParams();
 return <UploadContent key={JSON.stringify([params.get("galeria"),params.get("projeto")])}/>;
}

export default function UploadPage(){return <Suspense fallback={<div/>}><GalleryUpload/></Suspense>}
