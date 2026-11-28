import sharp from "sharp";
import type { WatermarkStyle } from "./gallery-watermark-config";
const xml:Record<string,string>={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"};
const escapeXml=(s:string)=>s.replace(/[&<>"\']/g,c=>xml[c]??c);
export async function compositeWatermark(input:Buffer,style:WatermarkStyle,opacity:number,limit:number,studioName:string,logo:Buffer|null=null){
 const {data:base,info}=await sharp(input,{limitInputPixels:65_000_000}).rotate().resize({width:limit,height:limit,fit:"inside",withoutEnlargement:true}).toBuffer({resolveWithObject:true});
 const {width:w,height:h}=info;
 const alpha=Math.min(.7,Math.max(.05,opacity/100));
 const factor=style.tamanho==="pequeno"?.16:style.tamanho==="grande"?.36:.25;
 let overlay:Buffer;
 if(logo&&style.tipo==="logo"){
  try{
   const repeated=style.posicao==="repetida";
   // Use the short photo edge for consistent, large tiles in either orientation.
   const tileFactor=style.tamanho==="pequeno"?.4:style.tamanho==="grande"?.8:.6;
   const tileSize=Math.max(1,Math.round(Math.min(w,h)*tileFactor));
   const {data,info:li}=await sharp(logo,{limitInputPixels:16_000_000}).rotate().resize({width:repeated?tileSize:Math.max(1,Math.round(w*factor)),height:repeated?tileSize:Math.max(1,Math.round(h*.22)),fit:"inside"}).toColourspace("srgb").ensureAlpha().raw().toBuffer({resolveWithObject:true});
   for(let i=3;i<data.length;i+=4)data[i]=Math.round(data[i]*alpha);
   const mark=await sharp(data,{raw:{width:li.width,height:li.height,channels:4}}).png().toBuffer();
   // Tile the real logo without gutters or margins; libvips clips edge tiles.
   // Preserve the original aspect ratio and alpha (including transparent artwork).
   if(repeated)return await sharp(base).composite([{input:mark,tile:true,gravity:"northwest"}]).jpeg({quality:90,mozjpeg:true}).toBuffer();
   const margin=Math.min(24,Math.floor(w*.04),Math.floor(h*.04));
   const positions:{input:Buffer;left:number;top:number}[]=[];
   positions.push({input:mark,left:style.posicao==="inferior"?Math.max(0,w-li.width-margin):Math.floor((w-li.width)/2),top:style.posicao==="inferior"?Math.max(0,h-li.height-margin):Math.floor((h-li.height)/2)});
   return sharp(base).composite(positions).jpeg({quality:90,mozjpeg:true}).toBuffer();
  }catch{/* Missing or unreadable logo falls back to a text mark, never a clean image. */}
 }
 const label=(style.texto.trim()||String(studioName||"FOTURA").trim()||"FOTURA").replace(/[\u0000-\u001f\u007f]/g," ").slice(0,64);
 const fs=Math.max(1,Math.floor(Math.min(w*factor/Math.max(5,label.length)*1.8,h*.08)));
 const text=(x:number,y:number,rotation=0)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="middle" transform="rotate('+rotation+' '+x+' '+y+')" font-family="sans-serif" font-weight="700" font-size="'+fs+'" fill="white" fill-opacity="'+alpha+'" stroke="black" stroke-opacity="'+Math.min(.7,alpha+.1)+'" stroke-width="'+Math.max(.5,fs*.035)+'" paint-order="stroke">'+escapeXml(label)+'</text>';
 const marks:string[]=[];
 if(style.posicao==="repetida"){for(const x of [.25,.75])for(const y of [.16,.4,.64,.88])marks.push(text(w*x,h*y,-24));}
 else marks.push(text(style.posicao==="inferior"?w*.72:w*.5,style.posicao==="inferior"?h*.91:h*.5));
 overlay=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+marks.join("")+'</svg>');
 return sharp(base).composite([{input:overlay}]).jpeg({quality:90,mozjpeg:true}).toBuffer();
}
