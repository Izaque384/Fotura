import "server-only";
import type { createServiceClient } from "./supabase-server";
import { isProtectedProof, readWatermark, watermarkOpacity } from "./gallery-watermark-config";
type DB=ReturnType<typeof createServiceClient>;
type Gallery={user_id:unknown;projeto_id?:unknown;prova?:unknown;etapa?:unknown;entrega_publicada_em?:unknown;watermark_ativo?:unknown;watermark_texto?:unknown;watermark_opacidade?:unknown};
// Project-level setting is authoritative, even if a folder sync was interrupted.
export async function galleryWatermark(db:DB,g:Gallery){
 let config={watermark_ativo:g.watermark_ativo,watermark_texto:g.watermark_texto,watermark_opacidade:g.watermark_opacidade};
 if(g.projeto_id){
  const {data,error}=await db.from("galeria_projetos").select("watermark_ativo,watermark_texto,watermark_opacidade").eq("id",String(g.projeto_id)).eq("user_id",String(g.user_id)).maybeSingle();
  if(error||!data)throw new Error("Não foi possível verificar a proteção do projeto.");
  config=data;
 }
 return {active:isProtectedProof({...g,...config}),style:readWatermark(config.watermark_texto),opacity:watermarkOpacity(config.watermark_opacidade)};
}
