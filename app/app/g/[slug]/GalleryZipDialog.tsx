"use client";
import {formatSize} from "../../../lib/format-size";
import {useEffect,useRef} from "react";
export type GalleryZipPlan={partes?:number;total:number;bytes:number|null;nome:string;url:string};
export default function GalleryZipDialog({plan,loading,error,requested,onClose,onRetry,onRequest}:{plan:GalleryZipPlan|null;loading:boolean;error:string;requested:boolean;onClose:()=>void;onRetry:()=>void;onRequest:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=dialog.current;if(!el)return;el.showModal();return()=>{if(el.open)el.close()}},[]);
 const size=plan?.bytes==null?"":" · "+formatSize(plan.bytes)+" aprox.";
 // Only successful ZIP responses carry Content-Disposition. Never force a JSON refusal into a .zip file.
 return <dialog ref={dialog} className="gc-zip-dialog" aria-labelledby="gc-zip-title" onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div className="gc-zip-content">
   <button type="button" className="gc-zip-close" aria-label="Fechar downloads" onClick={onClose}>×</button>
   <h2 id="gc-zip-title">Baixar todas as fotos</h2>
   {loading?<p role="status">Preparando o arquivo ZIP…</p>:error?<><p role="alert">{error}</p><button className="gc-zip-action" type="button" onClick={onRetry}>Tentar novamente</button></>:plan?<><p>{`${plan.total} ${plan.total===1?"foto original":"fotos originais"}${size} · 1 arquivo ZIP`}</p><a className="gc-zip-action" href={plan.url} onClick={onRequest}>{requested?"Baixar ZIP novamente":"Baixar ZIP"}</a>{requested&&<p role="status">Download solicitado. Se o navegador indicar falha, clique em “Baixar ZIP novamente” ou tente uma parte menor.</p>}{plan.partes && plan.partes>1?<details>
     <summary style={{cursor:"pointer"}}>Conexão lenta? Baixar em partes</summary>
     <div style={{maxHeight:"24vh",overflowY:"auto",display:"grid",gap:8,padding:8}}>
       {Array.from({length:plan.partes},(_,i)=><a key={i} onClick={onRequest} href={plan.url+"&parte="+(i+1)}>{`Parte ${i+1} de ${plan.partes}`}</a>)}
     </div>
   </details>:null}<small>No iPhone, abra o ZIP no aplicativo Arquivos para extrair as fotos.</small></>:null}
  </div>
  <style>{`
.gc-zip-dialog{position:fixed;inset:0;margin:auto;width:min(380px,calc(100% - 32px));max-height:calc(100% - 32px);padding:0;border:1px solid #e1dce9;border-radius:18px;background:#fff;color:#26233b;box-shadow:0 16px 56px #17132335;overflow:auto;box-sizing:border-box}
.gc-zip-dialog::backdrop{background:#16132650}
.gc-zip-content{position:relative;padding:24px;display:grid;gap:12px}
.gc-zip-content h2{font-size:20px;line-height:1.3;margin:0 28px 0 0}
.gc-zip-content p,.gc-zip-content small{font-size:13px;line-height:1.5;margin:0;color:#68647a}
.gc-zip-content .gc-zip-close{position:absolute;top:14px;right:14px;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:50%;background:#f3eff8;color:#26233b;font-size:24px;cursor:pointer}
.gc-zip-content .gc-zip-action{display:flex;justify-content:center;align-items:center;min-height:44px;border:0;border-radius:10px;background:#28213e;color:#fff;text-decoration:none;font-size:14px;font-weight:700;cursor:pointer;padding:10px 14px}
`}</style>
 </dialog>
}
