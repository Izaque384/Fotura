import { renderWatermarkedPhoto } from "../../../../lib/gallery-watermark-render.server";
import { galleryWatermark } from "../../../../lib/gallery-watermark-policy.server";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { createServiceClient } from "../../../../lib/supabase-server";
import { gallerySession } from "../../../../lib/access-version.server";
import { dataCalendarioExpirada } from "../../../../lib/date-only";
import { uuidValido } from "../../../../lib/validation";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { variantePublicaDaGaleria } from "../../../../lib/public-gallery-media-variant";
import { downloadPrivateMediaBlob } from "../../../../lib/media-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function erro(status: number) {
 return new Response(null, {status, headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, noarchive"}});
}

/** Renderiza uma prévia de maior qualidade, inclusive para fotos antigas.
 * Nunca entrega diretamente os bytes originais e aplica as regras de acesso. */
export async function GET(req: NextRequest) {
 const galeriaId=req.nextUrl.searchParams.get("galeria")?.trim()??"";
 const arquivo=req.nextUrl.searchParams.get("arquivo")?.trim()??"";
 const modo=req.nextUrl.searchParams.get("modo");
 if(!uuidValido(galeriaId)||!arquivo||arquivo.length>300||
    /[\\/\u0000-\u001f\u007f]/.test(arquivo)||arquivo==="."||arquivo===".."||
    (modo!=="grade"&&modo!=="lightbox"))return erro(400);
 if(!await consumirRateLimit(req,"gallery_preview_image",galeriaId,60,modo==="grade"?600:180))return erro(429);

 const db=createServiceClient();
 const {data:galeria,error:erroGaleria}=await db.from("galerias")
  .select("id,user_id,visivel,link_ate,tem_senha,etapa,prova,entrega_publicada_em,projeto_id,watermark_ativo,watermark_texto,watermark_opacidade")
  .eq("id",galeriaId).maybeSingle();
 if(erroGaleria)return erro(503);
 if(!galeria||galeria.visivel===false)return erro(404);
 if(dataCalendarioExpirada(galeria.link_ate as string|null))return erro(403);
 if(galeria.tem_senha&&!(await gallerySession(req, db, galeriaId, galeria.projeto_id)))return erro(401);
 try{
  const [variante,protection]=await Promise.all([variantePublicaDaGaleria(db,galeria),galleryWatermark(db,galeria)]);
  if(protection.active){
   const base=String(galeria.user_id)+"/"+galeriaId+(variante==="entrega"?"/entrega":"");
   const path=base+(modo==="grade"?"/thumbs/":"/")+arquivo;
   const blob=await downloadPrivateMediaBlob(db,"fotos",path);
   if(!blob||blob.size<1||blob.size>50*1024*1024)return erro(404);
   const image=await renderWatermarkedPhoto(db,String(galeria.user_id),Buffer.from(await blob.arrayBuffer()),protection.style,protection.opacity,modo==="grade"?1080:2100);
   return new Response(new Uint8Array(image),{status:200,headers:{"Content-Type":"image/jpeg","Content-Length":String(image.length),"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, noarchive","X-Content-Type-Options":"nosniff"}});
  }
  // The validated filename is a single segment under the authorized, published
  // gallery path. The private media registry verifies the exact object; never
  // enumerate the entire gallery for each preview request.
  const base=String(galeria.user_id)+"/"+galeriaId+(variante==="entrega"?"/entrega":"");
  const path=base+"/"+arquivo;
  const thumb=modo==="grade"?await downloadPrivateMediaBlob(db,"fotos",base+"/thumbs/"+arquivo):null;
  const blob=thumb??await downloadPrivateMediaBlob(db,"fotos",path);
  if(!blob||blob.size<1||blob.size>50*1024*1024)return erro(404);
  const limite=modo==="grade"?960:2560;
  const pipeline=sharp(Buffer.from(await blob.arrayBuffer()),{limitInputPixels:65_000_000})
   .rotate().resize({width:limite,height:limite,fit:"inside",withoutEnlargement:true,kernel:sharp.kernel.lanczos3,fastShrinkOnLoad:modo==="grade"});
  const image=await (modo==="grade"?pipeline.webp({quality:88,effort:2}):pipeline.jpeg({quality:95,chromaSubsampling:"4:4:4"})).toBuffer();
  // Never cache password-protected or proof previews. Public delivery URLs
  // already have a signed lifetime; keep derivatives private and short-lived.
  const cache=!galeria.tem_senha&&!galeria.prova&&!galeria.link_ate&&galeria.etapa==="entrega"?"private, max-age=120, must-revalidate":"private, no-store";
  return new Response(new Uint8Array(image),{status:200,headers:{
   "Content-Type":modo==="grade"?"image/webp":"image/jpeg","Content-Length":String(image.length),
   "Cache-Control":cache,"X-Robots-Tag":"noindex, noarchive",
   "X-Content-Type-Options":"nosniff"
  }});
 }catch{return erro(503)}
}
