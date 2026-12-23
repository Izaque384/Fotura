import { notify } from "../../components/PanelKit";
import {useEffect,useRef,useState} from "react";
import {QRCodeSVG} from "qrcode.react";
import css from "./viewer.module.css";
import type {Meta} from "./gallery-types";

export function PixDialog({order,studio,action}:{order:NonNullable<Meta["pix"]>;studio:string;action:(name:"informar"|"cancelar")=>Promise<void>}){
  const ref=useRef<HTMLDialogElement>(null);
  const [busy,setBusy]=useState(false);

  const [expired,setExpired]=useState(()=>Date.parse(order.expira_em)<=Date.now());
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    const timer=setTimeout(()=>setExpired(true),Math.max(0,Date.parse(order.expira_em)-Date.now()));
    return ()=>{clearTimeout(timer);dialog.close()};
  },[order.expira_em]);
  async function send(name:"informar"|"cancelar"){
    if(busy)return;
    if(name==="cancelar"&&!window.confirm("Cancelar este código? Se já pagou, use Já paguei."))return;
    setBusy(true);
    try{await action(name)}catch{notify("Atualize a galeria para verificar o pedido. Se já pagou, não pague novamente.","error")}
    finally{setBusy(false)}
  }
  const total=(order.valor_total_centavos/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  return <div className={css.page}><dialog className={css.modal} ref={ref} aria-labelledby="pix-title" onCancel={e=>e.preventDefault()}>
    <div className={css.sheet}>
      <h2 id="pix-title">PIX de {total}</h2>
      <p>{order.qtd_extras===1?"1 foto extra":order.qtd_extras+" fotos extras"}. Pagamento direto para {studio}. Confira o destinatário no aplicativo do banco.</p>
      <p>O fotógrafo confere o recebimento em até 1 dia útil. Após a aprovação, as extras ficam disponíveis para download quando ele publicar as fotos finais.</p>
      {expired?<><p>Pedido expirado. Não use este código. Se já pagou, fale com o fotógrafo.</p><button onClick={()=>location.reload()}>Voltar à galeria</button></>:<>
        <QRCodeSVG value={order.pix_codigo} size={210} marginSize={4} style={{margin:"auto",display:"block",maxWidth:"100%",height:"auto"}}/>
        <p>Válido por 24 horas a partir da emissão. Use até {new Date(order.expira_em).toLocaleString("pt-BR")}. Depois, descarte o código.</p>
        <textarea readOnly aria-label="PIX copia e cola" style={{width:"100%"}} value={order.pix_codigo} onFocus={e=>e.target.select()}/>
        <button data-panel-action="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(order.pix_codigo);notify("Código copiado.")}catch{notify("Selecione e copie o código acima.","warning")}}}>Copiar código PIX</button>
        <button data-panel-action="primary" className={css.primary} disabled={busy} onClick={()=>void send("informar")}>Já paguei</button>
        <button disabled={busy} onClick={()=>void send("cancelar")}>Cancelar e rever seleção</button>
      </>}

    </div>
  </dialog></div>
}
