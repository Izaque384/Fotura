"use client";

import {useEffect,useRef,useState} from "react";
import {PanelButton} from "./PanelKit";

function Preview({file}:{file:File}){
  const [url,setUrl]=useState("");
  useEffect(()=>{
    const src=URL.createObjectURL(file);
    setUrl(src);
    return ()=>URL.revokeObjectURL(src);
  },[file]);
  return <figure style={{margin:0,minWidth:0}}>
    {url&&<img src={url} loading="lazy" decoding="async" alt={file.name} style={{display:"block",width:"100%",aspectRatio:"1",objectFit:"contain",background:"var(--ft-surface-muted)",borderRadius:10}}/>}
    <figcaption title={file.name} style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontSize:"var(--ft-font-sm)"}}>{file.name}</figcaption>
  </figure>;
}

export function UploadPreviews({files}:{files:File[]}){
  return files.length?<div aria-label="Fotos selecionadas" style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(86px,1fr))",gap:10,maxHeight:245,overflow:"auto",marginBlock:12}}>
    {files.map((file,i)=><Preview key={i+"-"+file.name} file={file}/>)}
  </div>:null;
}

export function UploadProgress({done,total,final=false}:{done:number;total:number;final?:boolean}){
  const panel=useRef<HTMLDivElement>(null);
  useEffect(()=>{panel.current?.scrollIntoView({block:"nearest"})},[]);
  const percent=total?Math.floor(done*100/total):0;
  return <div ref={panel} role="status" style={{padding:14,marginBlock:12,background:"var(--ft-surface-muted)",borderRadius:12,scrollMarginBlock:92}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,fontSize:"var(--ft-font-sm)"}}>
      <span>{total?done+"/"+total+(total===1?(final?" foto final enviada":" foto enviada"):final?" fotos finais enviadas":" fotos enviadas"):"Preparando envio…"}</span><strong>{percent}%</strong>
    </div>
    <progress value={percent} max={100} aria-label="Envio de fotos" style={{width:"100%",height:8,accentColor:"var(--ft-primary)"}}/>
    {total>0&&done===total&&<small>Finalizando envio…</small>}
  </div>;
}

export function UploadGuard({active}:{active:boolean}){
  const dialog=useRef<HTMLDialogElement>(null);
  const action=useRef<(()=>void)|null>(null);
  const leaving=useRef(false);
  useEffect(()=>{
    if(!active)return;
    leaving.current=false;
    const url=location.href;
    const mark=()=>history.pushState({...history.state,foturaEnvio:true},"",url);
    mark();
    function ask(next:()=>void){
      action.current=next;
      if(!dialog.current?.open)dialog.current?.showModal();
    }
    function click(e:MouseEvent){
      if(leaving.current||e.ctrlKey||e.metaKey||e.shiftKey||!(e.target instanceof Element))return;
      const link=e.target.closest<HTMLElement>('a[href]:not([target="_blank"]):not([download]), .delivery-back, .studio-navigation nav button, .sn-brand, .sn-admin, #sn-options button');
      if(!link)return;
      e.preventDefault();e.stopImmediatePropagation();
      ask(()=>link.click());
    }
    function back(e:PopStateEvent){
      if(leaving.current||location.href!==url||e.state?.foturaEnvio)return;
      e.stopImmediatePropagation();mark();ask(()=>history.go(-2));
    }
    function unload(e:BeforeUnloadEvent){
      if(!leaving.current){e.preventDefault();e.returnValue=""}
    }
    document.addEventListener("click",click,true);
    window.addEventListener("popstate",back,true);
    window.addEventListener("beforeunload",unload);
    return ()=>{
      document.removeEventListener("click",click,true);
      window.removeEventListener("popstate",back,true);
      window.removeEventListener("beforeunload",unload);
      if(!leaving.current&&history.state?.foturaEnvio&&location.href===url)history.back();
    };
  },[active]);
  if(!active)return null;
  return <dialog ref={dialog} aria-labelledby="upload-exit-title" style={{margin:"auto",background:"var(--ft-surface)",color:"var(--ft-text)",border:"1px solid var(--ft-border)",borderRadius:18,padding:24,width:"min(90vw,420px)"}}>
    <h2 id="upload-exit-title">Sair durante o envio?</h2>
    <p style={{marginBlock:16}}>O envio ainda não terminou. Se sair agora, algumas fotos podem ficar fora da galeria.</p>
    <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
      <PanelButton primary onClick={()=>dialog.current?.close()}>Continuar enviando</PanelButton>
      <PanelButton onClick={()=>{leaving.current=true;dialog.current?.close();action.current?.()}}>Sair mesmo assim</PanelButton>
    </div>
  </dialog>;
}
