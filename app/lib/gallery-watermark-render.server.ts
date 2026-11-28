import "server-only";
import { compositeWatermark } from "./gallery-watermark-composite";
import type { createServiceClient } from "./supabase-server";
import { downloadPrivateMediaBlob } from "./media-storage";
import type { WatermarkStyle } from "./gallery-watermark-config";
type DB=ReturnType<typeof createServiceClient>;
async function studioLogo(db:DB,owner:string,url:unknown){
 if(typeof url!=="string")return null;
 // Never fetch an arbitrary URL or accept a caller-supplied object key.
 let path=url.startsWith("/api/marca/")?url.slice("/api/marca/".length):"";
 if(!path){
  try{const parsed=new URL(url);const expected=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL||"");
   const prefix="/storage/v1/object/public/marca/";
   if(parsed.origin===expected.origin&&parsed.pathname.startsWith(prefix))path=decodeURIComponent(parsed.pathname.slice(prefix.length));
  }catch{return null}
 }
 const filename=path.slice(owner.length+1);
 if(!path.startsWith(owner+"/")||! /^[A-Za-z0-9][A-Za-z0-9._-]{0,189}$/.test(filename)||filename.includes(".."))return null;
 try{const blob=await downloadPrivateMediaBlob(db,"marca",path);if(!blob||blob.size>5*1024*1024)return null;return Buffer.from(await blob.arrayBuffer())}catch{return null}
}
export async function renderWatermarkedPhoto(db:DB,owner:string,input:Buffer,style:WatermarkStyle,opacity:number,limit:number){
 const {data:profile,error}=await db.from("perfis").select("nome_estudio,logo_url").eq("id",owner).maybeSingle();
 if(error)throw error;
 const logo=style.tipo==="logo"?await studioLogo(db,owner,profile?.logo_url):null;
 return compositeWatermark(input,style,opacity,limit,String(profile?.nome_estudio||"FOTURA"),logo);
}
