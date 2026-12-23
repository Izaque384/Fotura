"use client";
import {createPortal} from "react-dom";
import {useEffect, useState} from "react";
import {CheckIcon,CloseIcon,FolderIcon,UserIcon,ShoppingBagIcon,ActivityIcon,GridIcon} from "./FoturaIcons";
import { Children, type ComponentProps, type ReactNode } from "react";
import { motion } from "motion/react";

export function PanelButton({primary=false, ...props}: ComponentProps<typeof motion.button> & {primary?: boolean}) {
  return <motion.button type="button" {...props} data-panel-action={primary ? "primary" : "secondary"}/>;
}

export function Metrics({loading=false, children}: {loading?: boolean; children: ReactNode}) {
  return <section className="panel-metrics" aria-label="Resumo em números" aria-busy={loading}>
    {loading ? Children.map(children, () => <div aria-hidden="true"><strong>&nbsp;</strong><span>&nbsp;</span></div>) : children}
  </section>;
}

export function Metric({label,value,onClick}: {label:string;value:ReactNode;onClick?:()=>void}) {
  const singular:Record<string,string>={"Seleções aguardando cliente":"Seleção aguardando cliente",Projetos:"Projeto",Galerias:"Galeria",Clientes:"Cliente",Fotos:"Foto",Provas:"Prova","Fotos finais":"Foto final","Fotos selecionadas":"Foto selecionada","Projetos com galerias":"Projeto com galerias","Fotos no projeto":"Foto no projeto","Seleções pendentes":"Seleção pendente"};
  if(value===1)label=singular[label]??label;
  const content = <><strong data-money={typeof value === "string" && /R\$\s/.test(value) ? "" : undefined}>{value}</strong>{" "}<span>{label}</span></>;
  return onClick ? <button type="button" onClick={onClick}>{content}</button> : <div>{content}</div>;
}

export function StatusPill({children, className, status}: {children:string; className?:string; status?:string}) {
  const code = status || children;
  const tone = /^(entregue|com entrega|pago|finalizada|seleção finalizada|seleção concluída|ativa|ativo)/i.test(code) ? "ok"
    : /^(falhou|falha|cancelado|expirad|erro)/i.test(code) ? "error"
    : /^(aguardando|em seleção|pendente|preparando|seleção disponível|seleção aberta)/i.test(code) ? "waiting" : "active";
  return <span className={className} data-panel-pill={tone}>{children}</span>;
}

export function PanelLoading({label,shape="list"}:{label:string;shape?:"list"|"plans"|"photos"|"upload"|"profile"}){
  const list=shape==="list";
  return <div className="ft-skeleton" data-shape={shape} role="status" aria-label={label} aria-busy="true">
    {Array.from({length:shape==="upload"?1:shape==="photos"?6:list?4:3},(_,i)=>
      <div key={i} aria-hidden="true"><i/><div><b/><span/></div><em/></div>)}
  </div>;
}

const emptyIcons={projects:FolderIcon,clients:UserIcon,sales:ShoppingBagIcon,activity:ActivityIcon,search:GridIcon};
export function EmptyState({kind,title,description,children}:{kind:keyof typeof emptyIcons; title:string;description:string;children?:ReactNode}){
  const Icon=emptyIcons[kind];
  return <div className="ft-empty"><i aria-hidden="true"><Icon size={21}/></i>
    <strong>{title}</strong><p>{description}</p>{children}</div>;
}

type Tone="success"|"error"|"warning";
type Feedback={message:string;tone:Tone};
const channel="fotura:feedback";
export function notify(message:string,tone:Tone="success"){
  if(message) window.dispatchEvent(new CustomEvent<Feedback>(channel,{detail:{message,tone}}));
}
export function ActionFeedback({message,tone="success"}:{message:string;tone?:Tone}){
  useEffect(()=>{notify(message,tone)},[message,tone]);
  return null;
}

function Toast({item,remove}:{item:Feedback;remove:()=>void}){
  const [closing,setClosing]=useState(false);
  const [paused,pause]=useState(false);
  useEffect(()=>{
    if(paused&&!closing)return;
    const timer=window.setTimeout(()=>closing?remove():setClosing(true),closing?220:3000);
    return ()=>window.clearTimeout(timer);
  },[closing,paused,item.tone,remove]);
  return <div className="ft-toast" data-tone={item.tone} data-closing={closing}
    onFocus={()=>pause(true)} onBlur={()=>pause(false)}>
    <i aria-hidden="true">{item.tone==="success"?<CheckIcon size={17}/>:"!"}</i>
    <span role={item.tone==="error"?"alert":"status"}>{item.message}</span>
    <button type="button" aria-label="Dispensar mensagem" onClick={()=>setClosing(true)}><CloseIcon size={16}/></button>
  </div>;
}
export function ToastRegion(){
  const [dialog,setDialog]=useState<HTMLDialogElement|null>(null);
  const [items,setItems]=useState<(Feedback&{id:number;remove:()=>void})[]>([]);
  useEffect(()=>{
    let id=0;
    function receive(event:Event){
      const next=(event as CustomEvent<Feedback>).detail;
      const key=++id;
      const open=document.querySelector<HTMLDialogElement>("dialog[open]");
      setDialog(open);
      if(open)open.addEventListener("close",()=>setDialog(current=>current===open?null:current),{once:true});
      const remove=()=>setItems(list=>list.filter(item=>item.id!==key));
      setItems(list=>[...list.filter(item=>item.message!==next.message).slice(-2),{...next,id:key,remove}]);
    }
    window.addEventListener(channel,receive);
    return ()=>window.removeEventListener(channel,receive);
  },[]);
  const region=<div className="ft-toasts">{items.map(item=><Toast key={item.id} item={item} remove={item.remove}/>)}</div>;
  return dialog?.open?createPortal(region,dialog):region;
}
