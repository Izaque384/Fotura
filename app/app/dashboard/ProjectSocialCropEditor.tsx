"use client";
import { useRef, useState } from "react";
import { DEFAULT_SOCIAL_CROP, socialCropRect, type SocialCrop } from "../../lib/project-social-crop";

type Props = {
  value: SocialCrop; onChange: (v: SocialCrop) => void;
  imageUrl: string | null; title: string; description: string;
  choose: () => void; canChoose: boolean; disabled: boolean; blocked: boolean;
};
const clamp = (n: number) => Math.min(100, Math.max(0, n));

function CropPreview({ imageUrl, value, onChange, disabled }: Pick<Props, "imageUrl" | "value" | "onChange" | "disabled">) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; dx: number; dy: number } | null>(null);
  const rect = size && socialCropRect(size.w, size.h, value);
  return <div style={{ position:"relative", aspectRatio:"1200 / 630", overflow:"hidden", background:"#211d2e", touchAction:"none", cursor:disabled?"default":"grab" }}
    onPointerDown={e=>{
      if(disabled || !size || !rect || !imageUrl || failed || e.button!==0)return;
      const box=e.currentTarget.getBoundingClientRect();
      drag.current={x:e.clientX,y:e.clientY,cx:value.x,cy:value.y,dx:(size.w-rect.width)*box.width/rect.width,dy:(size.h-rect.height)*box.height/rect.height};
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e=>{const d=drag.current;if(!d||disabled)return;onChange({...value,x:d.dx?clamp(d.cx-(e.clientX-d.x)*100/d.dx):value.x,y:d.dy?clamp(d.cy-(e.clientY-d.y)*100/d.dy):value.y})}}
    onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}} onLostPointerCapture={()=>{drag.current=null}}>
    {imageUrl&&!failed?<img src={imageUrl} alt="Enquadramento da prévia de compartilhamento" draggable={false}
      onLoad={e=>setSize({w:e.currentTarget.naturalWidth,h:e.currentTarget.naturalHeight})} onError={()=>setFailed(true)}
      style={rect&&size?{position:"absolute",maxWidth:"none",maxHeight:"none",width:(size.w/rect.width*100)+"%",height:(size.h/rect.height*100)+"%",left:(-rect.left/rect.width*100)+"%",top:(-rect.top/rect.height*100)+"%",pointerEvents:"none",objectFit:"fill"}:{position:"absolute",width:"100%",height:"100%",objectFit:"cover",pointerEvents:"none"}}/>:
      <div style={{position:"absolute",inset:0,display:"grid",placeItems:"center",color:"#fff",padding:16,textAlign:"center"}}>{failed?"Não foi possível carregar a fotografia. Escolha outra ou atualize a página.":"Nenhuma imagem de compartilhamento selecionada."}</div>}
  </div>;
}

export default function ProjectSocialCropEditor(p: Props) {
  return <div style={{display:"grid",gap:12}}>
    <p className="pw-note">Escolha e enquadre a imagem exibida ao enviar o link. A capa da galeria e as fotos originais não serão modificadas.</p>
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      <button type="button" disabled={p.disabled||!p.canChoose} onClick={p.choose}>Escolher foto para o link</button>
      <button type="button" disabled={p.disabled} onClick={()=>p.onChange({...DEFAULT_SOCIAL_CROP})}>Usar capa do projeto</button>
    </div>
    <small>{p.value.foto?"Foto personalizada: "+p.value.foto.arquivo:"Usando a capa do projeto"}</small>
    {p.blocked&&<p className="pw-note" role="status">A imagem pode ser ocultada na prévia pública pelas configurações de privacidade, validade ou marca-d’água. O editor abaixo é visível apenas para você.</p>}
    <div style={{border:"1px solid var(--ft-border)",borderRadius:12,overflow:"hidden"}}>
      <CropPreview key={p.imageUrl||"empty"} imageUrl={p.imageUrl} value={p.value} onChange={p.onChange} disabled={p.disabled}/>
      <div style={{background:"#103c30",color:"#fff",padding:"12px 14px",display:"grid",gap:5,overflowWrap:"anywhere"}}>
        <strong>{p.title||"Projeto"}</strong>
        {p.description&&<small style={{opacity:.8,display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical",overflow:"hidden"}}>{p.description}</small>}
        <small style={{opacity:.75}}>foturax.com.br</small>
      </div>
    </div>
    <small>Simulação do WhatsApp · 1200 × 630 · arraste a foto ou ajuste os controles.</small>
    <label className="pw-field">Zoom — {Math.round(p.value.zoom*100)}%<input type="range" min={1} max={3} step={0.01} value={p.value.zoom} disabled={p.disabled||!p.imageUrl} onChange={e=>p.onChange({...p.value,zoom:Number(e.target.value)})}/></label>
    <label className="pw-field">Posição horizontal<input type="range" min={0} max={100} step={1} value={p.value.x} disabled={p.disabled||!p.imageUrl} onChange={e=>p.onChange({...p.value,x:Number(e.target.value)})}/></label>
    <label className="pw-field">Posição vertical<input type="range" min={0} max={100} step={1} value={p.value.y} disabled={p.disabled||!p.imageUrl} onChange={e=>p.onChange({...p.value,y:Number(e.target.value)})}/></label>
    <button type="button" disabled={p.disabled} onClick={()=>p.onChange({...DEFAULT_SOCIAL_CROP,foto:p.value.foto})}>Restaurar enquadramento</button>
    <p className="pw-note">Salve as alterações para atualizar a prévia e gerar automaticamente uma nova versão do link. Copie o novo link para compartilhar. Mensagens antigas podem manter a prévia anterior.</p>
  </div>;
}
