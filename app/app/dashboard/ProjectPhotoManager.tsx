"use client";
import {useRouter} from "next/navigation";
import { ActionFeedback, PanelButton } from "../components/PanelKit";
import { photoLabel } from "./presentation";
import {useEffect,useMemo,useRef,useState} from "react";
import {useStudioDialog} from "../components/useStudioDialog";
import ConfirmDialog from "../components/ConfirmDialog";
import {TrashIcon,CheckIcon, CloseIcon, PlusIcon} from "../components/FoturaIcons";
import {createClient} from "../../lib/supabase-client";

type Pasta={id:string;titulo:string;etapa:string;qtd:number};
type Foto={nome:string;thumb:string|null};
export default function ProjectPhotoManager({projetoId,pastas,pastaInicial,fechar,atualizar,galeriaUnica=false}:{projetoId:string;pastas:Pasta[];pastaInicial:string;fechar:()=>void;atualizar:(pasta:string,alteracao:{capa?:Foto;movidas?:string[];destino?:string})=>void;galeriaUnica?:boolean}){
 const router=useRouter();
 const [confirmando,setConfirmando]=useState(false);
 const excluindo=useRef(false);
 const dialog = useStudioDialog<HTMLElement>(true);
 const supabase=useMemo(()=>createClient(),[]);
 const [entrega,setEntrega]=useState<{variante:string;publicadaEm:string|null}|null>(null);
 const [total,setTotal]=useState<number|null>(null);
 const [pasta,setPasta]=useState(pastaInicial),[destino,setDestino]=useState(""),[fotos,setFotos]=useState<Foto[]>([]),[selecionadas,setSelecionadas]=useState<string[]>([]);
 const [carregando,setCarregando]=useState(true),[busy,setBusy]=useState(false),[aviso,setAviso]=useState(""),[erro,setErro]=useState(false),[proximo,setProximo]=useState<number|null>(null),[capa,setCapa]=useState<string|null>(null);
 const origem=pastas.find(x=>x.id===pasta);const destinos=pastas.filter(x=>x.id!==pasta&&x.etapa==="prova");
 async function token(){return (await supabase.auth.getSession()).data.session?.access_token??""}
 const selecionadasSet=useMemo(()=>new Set(selecionadas),[selecionadas]);
 const loadRequest=useRef<AbortController|null>(null);
 async function listar(id:string,offset=0){
  loadRequest.current?.abort();
  const controller=new AbortController();
  loadRequest.current=controller;
  setCarregando(true);
  if(offset===0){setEntrega(null);setTotal(null);setFotos([]);setSelecionadas([]);setProximo(null);setCapa(null)}
  try{const access=await token();if(!access)throw Error("Sessão expirada.");const u=new URLSearchParams({projeto:projetoId,pasta:id,offset:String(offset)});
   const r=await fetch("/api/projeto/fotos?"+u,{headers:{Authorization:`Bearer ${access}`},cache:"no-store",signal:controller.signal});const data=await r.json();if(!r.ok)throw Error(data.error??"Não foi possível carregar.");
   if(controller.signal.aborted)return;
   if(offset===0)setEntrega(data.etapa==="entrega"?{variante:data.variante,publicadaEm:data.publicadaEm}:null);
   setTotal(data.total);
   setFotos(a=>offset===0?data.fotos:[...a,...data.fotos]);setProximo(data.hasMore?data.proximoOffset:null);setCapa(data.capa??null);
   return true;
  }catch(e){if(controller.signal.aborted)return;setErro(true);setAviso(e instanceof Error?e.message:"Erro ao listar fotos.")}finally{if(!controller.signal.aborted)setCarregando(false)}
 }
 useEffect(()=>{void listar(pasta);return ()=>loadRequest.current?.abort()},[pasta,projetoId]);
 const arrastada=useRef("");
 async function moverFoto(foto:string,alvo:string){
   if(!foto||foto===alvo||busy||carregando)return;
   const de=fotos.findIndex(f=>f.nome===foto),para=fotos.findIndex(f=>f.nome===alvo);
   if(de<0||para<0)return;
   setBusy(true);setErro(false);setAviso("");
   try{
     const r=await fetch("/api/projeto/fotos",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await token()},body:JSON.stringify({acao:"moverFoto",pasta,foto,alvo})});
     if(!r.ok)throw Error();
     const nova=[...fotos];
     nova.splice(para,0,...nova.splice(de,1));
     setFotos(nova);setAviso("Ordem salva na galeria.");
   }catch{setErro(true);setAviso("Não foi possível salvar a ordem. Tente novamente.")}
   finally{setBusy(false)}
 }
 function encerrar(){fechar()}
 useEffect(()=>{function esc(e:KeyboardEvent){if(e.key==="Escape"&&!busy&&!confirmando){fechar()}}window.addEventListener("keydown",esc);return()=>window.removeEventListener("keydown",esc)},[busy,fechar,confirmando]);
 function alternar(nome:string){setSelecionadas(a=>a.includes(nome)?a.filter(n=>n!==nome):[...a,nome])}
 async function acao(operacao:"capa"|"mover"){
  setErro(false);setAviso("");setBusy(true);
  try{
   if(operacao==="mover"&&(galeriaUnica||!destino))throw Error("Escolha a galeria de destino.");
   let moved=0;
   for(let start=0;start<selecionadas.length;start+=25){
     const access=await token();
     if(!access)throw Error("Sessão expirada.");
     const batch=selecionadas.slice(start,start+25);
     const body=operacao==="capa"?{acao:"capa",projeto:projetoId,pasta,foto:batch[0]}:{acao:"mover",projeto:projetoId,pasta,destino,fotos:batch};
     const r=await fetch("/api/projeto/fotos",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+access},body:JSON.stringify(body)});
     const data=await r.json();
     moved+=data.movidas?.length??0;
     if(data.movidas?.length)atualizar(pasta,{movidas:data.movidas,destino});
     if(!r.ok)throw Error((moved?moved+(moved===1?" foto movida. ":" fotos movidas. "):"")+(data.error||"Não foi possível concluir."));
     if(operacao==="capa"){
       atualizar(pasta,{capa:fotos.find(f=>f.nome===batch[0])});
       setCapa(batch[0]);
       break;
     }
     setAviso(moved+" de "+selecionadas.length+(selecionadas.length===1?" foto movida.":" fotos movidas."));
   }
   setSelecionadas([]);if(operacao==="mover")await listar(pasta);
   setAviso(operacao==="capa"?"Capa da galeria atualizada.":moved===1?"1 foto movida com sucesso.":`${moved} fotos movidas com sucesso.`);
  }catch(e){if(operacao==="mover"){await listar(pasta);}setErro(true);setAviso(e instanceof Error?e.message:"Erro.")}finally{setBusy(false)}
 }
 const quantidade=selecionadas.length;
 const resumo=quantidade===1?"1 foto":quantidade+" fotos";
 const publicada=Boolean(entrega);
 const podeExcluir=!busy&&!carregando&&(publicada
   ? quantidade===1&&(total??0)>1
   : origem?.etapa==="prova"&&quantidade>0);
 async function excluir(){
   if(!confirmando||!podeExcluir||excluindo.current)return;
   excluindo.current=true;
   setBusy(true);setErro(false);setAviso("");
   let removidas=0;
   let mensagem="Não foi possível confirmar a exclusão. Confira as fotos restantes e tente novamente.";
   try{
     for(let start=0;start<quantidade;start+=10){
       const access=await token();
       if(!access){mensagem="Sessão expirada. Entre novamente.";throw Error()}
       const lote=selecionadas.slice(start,start+10);
       const r=await fetch("/api/projeto/fotos",{method:"DELETE",headers:{"Content-Type":"application/json",Authorization:"Bearer "+access},
         body:JSON.stringify({projeto:projetoId,pasta,fotos:lote,confirmar:true,entrega:entrega?{...entrega,foto:lote[0]}:undefined})});
       const data=await r.json();
       const excluidas=lote.filter(nome=>Array.isArray(data.excluidas)&&data.excluidas.includes(nome));
       if(excluidas.length){
         removidas+=excluidas.length;
         atualizar(pasta,{movidas:excluidas});
       }
       if(!r.ok||excluidas.length!==lote.length){mensagem=data.error||mensagem;throw Error()}
     }
     if(!await listar(pasta))return;
     setAviso(quantidade===1?"1 foto excluída.":resumo+" excluídas.");
   }catch{
     await listar(pasta);
     setErro(true);
     setAviso((removidas?removidas+" de "+quantidade+" fotos excluídas. ":"")+mensagem);
   }finally{
     setBusy(false);setConfirmando(false);excluindo.current=false;
   }
 }
 return <div className="ft-photo-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)encerrar()}}>
  <section inert={confirmando} ref={dialog} className="ft-photo-manager" role="dialog" aria-modal="true" aria-label="Gerenciar fotos do projeto">
   <header><div><h2>Gerenciar fotos</h2>{!galeriaUnica&&!publicada&&<p>Selecione fotos para definir a capa ou movê-las entre galerias antes da seleção do cliente.</p>}</div><button type="button" onClick={encerrar} disabled={busy} aria-label="Fechar"><CloseIcon size={18}/></button></header>
   <div className="ft-photo-actions"><PanelButton className="ft-add-photos" disabled={busy||!origem}
     onClick={()=>router.push(`/upload?galeria=${pasta}&projeto=${projetoId}`)}>
     <PlusIcon size={15}/> Adicionar fotos
   </PanelButton>
   <button type="button" className="ft-photo-delete" disabled={!podeExcluir} onClick={()=>setConfirmando(true)}>
     <TrashIcon size={15}/> {quantidade?"Excluir "+resumo:"Excluir fotos"}
   </button></div>
   {!galeriaUnica&&<div className="ft-photo-controls"><label>Galeria de origem<select value={pasta} disabled={busy} onChange={e=>{setPasta(e.target.value);setDestino("");setAviso("");setErro(false)}}>{pastas.map(x=><option key={x.id} value={x.id}>{`${x.titulo} · ${x.qtd} ${x.qtd===1?"foto":"fotos"}`}</option>)}</select></label><label>Destino (para mover)<select value={destino} disabled={busy||origem?.etapa!=="prova"} onChange={e=>setDestino(e.target.value)}><option value="">Escolher outra galeria</option>{destinos.map(x=><option key={x.id} value={x.id}>{x.titulo}</option>)}</select></label></div>}
   <div className="ft-photo-toolbar"><span role="status">{carregando ? "Carregando fotos…" : total==null ? "Total indisponível" :
     `${selecionadas.length} de ${total} ${selecionadas.length===1?"selecionada":"selecionadas"}${proximo!==null?" · "+fotos.length+(fotos.length===1?" carregada":" carregadas"):""}`}</span><button type="button" onClick={()=>setSelecionadas(fotos.map(f=>f.nome))} disabled={busy||!fotos.length}>Selecionar carregadas</button><button type="button" onClick={()=>setSelecionadas([])} disabled={busy||!selecionadas.length}>Limpar seleção</button></div>
   {publicada?<p className="ft-photo-warning">{total===1?"A última foto da entrega não pode ser excluída.":"Entrega publicada. Selecione uma foto por vez para excluir."}</p>:origem?.etapa!=="prova"&&<p className="ft-photo-warning">Esta galeria já está em preparação ou entrega. A movimentação e a exclusão estão bloqueadas para preservar os arquivos do cliente.</p>}
   <ActionFeedback message={aviso} tone={erro?"error":"success"}/>
   <div className="ft-photo-grid" aria-busy={carregando}>
    {carregando&&!fotos.length&&Array.from({length:Math.min(120,origem?.qtd??0)},(_,i)=>(
      <button type="button" disabled className="ft-photo-tile" aria-hidden="true" key={i} style={{cursor:"default"}}>
        <div className="ft-photo-preview"/>
        <div className="ft-photo-name"><span className="ft-photo-check"/><span>&nbsp;</span></div>
      </button>
    ))}
    {fotos.map((f,index)=><button draggable={!busy&&!carregando}
      onDragStart={e=>{arrastada.current=f.nome;e.dataTransfer.setData("text/plain",photoLabel(f.nome,index));e.dataTransfer.effectAllowed="move"}}
      onDragEnd={()=>{arrastada.current=""}}
      onDragOver={e=>e.preventDefault()}
      onDrop={e=>{e.preventDefault();void moverFoto(arrastada.current,f.nome)}}
      onKeyDown={e=>{if(e.altKey&&(e.key==="ArrowLeft"||e.key==="ArrowRight")){e.preventDefault();const alvo=fotos[index+(e.key==="ArrowLeft"?-1:1)];if(alvo)void moverFoto(f.nome,alvo.nome)}}}
      className={"ft-photo-tile"+(selecionadasSet.has(f.nome)?" selected":"")} type="button" key={f.nome} onClick={()=>alternar(f.nome)} aria-pressed={selecionadasSet.has(f.nome)} disabled={busy}><div className="ft-photo-preview">{f.thumb?<img draggable={false} src={f.thumb} alt="" loading={index<6?"eager":"lazy"} fetchPriority={index<3?"high":"auto"} decoding="async"/>:<span>Foto</span>}{capa===f.nome&&<span className="ft-photo-coverflag">Capa</span>}</div><div className="ft-photo-name"><span className="ft-photo-check" aria-hidden="true">{selecionadasSet.has(f.nome)&&<CheckIcon size={14}/>}</span><span title={photoLabel(f.nome,index)}>{photoLabel(f.nome,index)}</span></div></button>)}
    {!carregando&&!erro&&!fotos.length&&<p>Nenhuma foto nesta galeria.</p>}
   </div>
   {proximo!==null&&<button className="ft-photo-more" type="button" disabled={carregando||busy} onClick={()=>void listar(pasta,proximo)}>{carregando?"Carregando…":"Carregar mais fotos"}</button>}
   <footer><small>{galeriaUnica?"A imagem selecionada pode ser usada como capa da galeria.":"Movimentações em lotes, apenas antes de seleções, vendas e entregas."}</small><div><button type="button" onClick={()=>void acao("capa")} disabled={busy||selecionadas.length!==1}>Definir como capa</button>{!galeriaUnica&&<button type="button" className="primary" onClick={()=>void acao("mover")} disabled={busy||!destino||!selecionadas.length||origem?.etapa!=="prova"}>{busy?"Processando…":"Mover fotos"}</button>}</div></footer>
  </section>
  <ConfirmDialog open={confirmando} danger loading={busy}
    title={"Excluir "+resumo+"?"}
    description={publicada?`Excluir “${selecionadas[0]}” da galeria “${origem?.titulo}”? O cliente perderá o acesso a essa foto. O original entregue e a miniatura serão apagados permanentemente. Cópias já baixadas continuam com o cliente.${capa&&selecionadasSet.has(capa)?" A capa atual também será removida.":""}`:`Você vai excluir ${resumo} da galeria “${origem?.titulo}”, incluindo os arquivos originais e as miniaturas. A galeria será mantida.${capa&&selecionadasSet.has(capa)?" A capa atual também será removida.":""} Esta ação não pode ser desfeita.`}
    confirmLabel={quantidade===1?"Excluir foto":"Excluir fotos"} onConfirm={()=>void excluir()} onCancel={()=>setConfirmando(false)}/>
  <style>{`
.ft-photo-overlay{position:fixed;inset:0;z-index:145;padding:20px;display:grid;place-items:center;background:#151321aa;backdrop-filter:blur(5px)}
.ft-photo-manager{width:min(860px,100%);max-height:93vh;overflow:auto;padding:20px;border-radius:18px;border:1px solid #dcd4eb;background:#fff;color:#282c42;box-shadow:0 30px 90px #17112866}
.ft-photo-manager header{display:flex;justify-content:space-between;gap:20px}.ft-photo-manager header small{font:800 10px inherit;color:#1d4ed8;letter-spacing:1px}.ft-photo-manager h2{margin:4px 0;font-size:22px}.ft-photo-manager header p{margin:0 0 14px;color:#7e8396;font-size:12px}.ft-photo-manager header button{height:33px;width:33px;border:1px solid #dcd6ea;border-radius:50%;background:#faf8fd}
.ft-photo-controls{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ft-photo-controls label{display:grid;gap:5px;color:#676d87;font-size:11px;font-weight:700}.ft-photo-controls select{min-width:0;max-width:100%;padding:10px;border:1px solid #dcd5e9;border-radius:9px;color:#343851;background:#faf9fd}
.ft-photo-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.ft-photo-delete{display:inline-flex;align-items:center;gap:6px;min-height:38px;border:1px solid #b4232f;border-radius:var(--ft-radius-control);padding:8px 12px;background:#fff;color:#b4232f;font-size:var(--ft-font-sm);font-weight:600;cursor:pointer}.ft-photo-delete:enabled:hover{background:#b4232f;color:#fff}.ft-photo-delete:disabled{opacity:.5;cursor:not-allowed}.ft-add-photos{display:inline-flex;gap:6px;align-items:center;margin-block:10px}.ft-photo-toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:13px 0;font-size:11px;color:#777d96}.ft-photo-toolbar button{border:0;background:transparent;color:#1d4ed8;font-weight:750;cursor:pointer}
.ft-photo-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;min-height:90px}.ft-photo-grid>p{grid-column:1/-1;text-align:center;color:#85899b}.ft-photo-tile{min-width:0;text-align:left;border:2px solid transparent;border-radius:10px;background:#f6f3fa;padding:5px;cursor:pointer}.ft-photo-tile.selected{border-color:#1d4ed8;background:#ede8fc}.ft-photo-preview{position:relative;aspect-ratio:4/3;display:grid;place-items:center;overflow:hidden;border-radius:7px;background:#e6e0ec;color:#85839a}.ft-photo-preview img{position:absolute;inset:0;height:100%;width:100%;object-fit:cover}.ft-photo-coverflag{position:absolute;top:5px;left:5px;padding:3px 7px;border-radius:8px;color:#fff;background:#1d4ed8;font-size:9px}
.ft-photo-name{display:flex;gap:6px;align-items:center;padding:6px 2px 2px}.ft-photo-name span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:10px}.ft-photo-name .ft-photo-check{font-size:15px;color:#1d4ed8;line-height:1}
.ft-photo-message,.ft-photo-warning{padding:10px;border-radius:8px;background:#ede9fa;color:#1d4ed8;font-size:11px}.ft-photo-message.err,.ft-photo-warning{background:#fff1de;color:#9a6116}
.ft-photo-more{display:block;margin:12px auto;padding:8px 13px;border:1px solid #d8d0e5;border-radius:9px;background:#fff;color:#1d4ed8;cursor:pointer}
.ft-photo-manager footer{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-top:16px;margin-top:16px;border-top:1px solid #e9e3f0}.ft-photo-manager footer small{color:#84869b;font-size:10px;max-width:400px}.ft-photo-manager footer>div{display:flex;gap:8px}.ft-photo-manager footer button{min-height:38px;border:1px solid #d8d1e4;border-radius:9px;padding:9px 12px;background:#fff;color:#605682;font-size:11px;font-weight:700;white-space:nowrap}.ft-photo-manager footer button.primary{border:0;color:#fff;background:#1d4ed8}.ft-photo-manager footer button:disabled{opacity:.5}
@media(max-width:700px){.ft-photo-overlay{padding:10px}.ft-photo-manager{padding:13px}.ft-photo-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.ft-photo-controls{grid-template-columns:1fr}.ft-photo-manager footer{flex-direction:column;align-items:stretch}.ft-photo-manager footer>div button{flex:1}}
`}</style>
 </div>
}
