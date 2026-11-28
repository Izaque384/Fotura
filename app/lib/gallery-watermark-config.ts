// Versioned compact representation compatible with the existing 80-character
// watermark_texto constraint. Legacy plain labels remain readable.
export type WatermarkStyle = { tipo: "texto"|"logo"; posicao: "repetida"|"centro"|"inferior"; tamanho: "pequeno"|"medio"|"grande"; texto: string };
export const watermarkDefault: WatermarkStyle = {tipo:"texto",posicao:"repetida",tamanho:"medio",texto:""};
export function readWatermark(value: unknown): WatermarkStyle {
 const raw=typeof value==="string"?value:"";
 const m=/^wm1:([tl])([rci])([pmg]):([\s\S]*)$/.exec(raw);
 if(!m)return {...watermarkDefault,texto:raw.slice(0,64)};
 return {tipo:m[1]==="l"?"logo":"texto",posicao:m[2]==="c"?"centro":m[2]==="i"?"inferior":"repetida",tamanho:m[3]==="p"?"pequeno":m[3]==="g"?"grande":"medio",texto:m[4].slice(0,64)};
}
export function encodeWatermark(value: WatermarkStyle): string {
 const t=value.tipo==="logo"?"l":"t",p=value.posicao==="centro"?"c":value.posicao==="inferior"?"i":"r",s=value.tamanho==="pequeno"?"p":value.tamanho==="grande"?"g":"m";
 return "wm1:"+t+p+s+":"+String(value.texto??"").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,64);
}
export function watermarkOpacity(value: unknown): number {
 const n=Number(value??22);return Number.isFinite(n)?Math.min(70,Math.max(5,Math.round(n))):22;
}
export function isProtectedProof(g:{prova?:unknown;etapa?:unknown;entrega_publicada_em?:unknown;watermark_ativo?:unknown}):boolean {
 return Boolean(g.prova)&&g.etapa!=="entrega"&&!g.entrega_publicada_em&&Boolean(g.watermark_ativo);
}
export function protectedPhotoUrl(id:string,nome:string,modo:"grade"|"lightbox"="grade") {
 return "/api/fotos/preview?"+new URLSearchParams({galeria:id,arquivo:nome,modo}).toString();
}
export function watermarkUpdate(body:{watermarkAtivo?:unknown;watermarkTexto?:unknown;watermarkOpacidade?:unknown}):Record<string,unknown>{
 const update:Record<string,unknown>={};
 if(typeof body.watermarkAtivo==="boolean")update.watermark_ativo=body.watermarkAtivo;
 if(body.watermarkTexto===null||typeof body.watermarkTexto==="string")update.watermark_texto=encodeWatermark(readWatermark(body.watermarkTexto));
 if(body.watermarkOpacidade!==undefined)update.watermark_opacidade=watermarkOpacity(body.watermarkOpacidade);
 return update;
}
