import { galleryWatermark } from "../../../../lib/gallery-watermark-policy.server";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { temAcessoDownload } from "../../../../lib/gallery-download-access";
import { gallerySession } from "../../../../lib/access-version.server";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { uuidValido } from "../../../../lib/validation";
import { dataCalendarioExpirada } from "../../../../lib/date-only";
import { galleryZipParts, galleryZipBytes, galleryZipVersion, safeZipName, ZIP_MAX_ENTRY_BYTES } from "../../../../lib/gallery-zip";
import { listarCatalogoGaleriaHibrido } from "../../../../lib/gallery-media-catalog";
import { issueZipTicket, verifyZipTicket, checkManifestProof, type ZipManifest } from "../../../../lib/gallery-zip-ticket";
import { verifiedR2Keys, signPrivateMediaUrls } from "../../../../lib/media-storage";
import { signPrivateMediaUrl } from "../../../../lib/media-storage";
import { variantePublicaDaGaleria } from "../../../../lib/public-gallery-media-variant";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";


function arquivoValido(nome: string) {
  return nome.length > 0 && nome.length <= 300 && !nome.includes("/") && !nome.includes("\\") && !/[\u0000-\u001f\u007f]/.test(nome);
}

export async function GET(req: NextRequest) {
  const galeria = req.nextUrl.searchParams.get("galeria")?.trim() ?? "";
  const arquivo = req.nextUrl.searchParams.get("arquivo")?.trim() ?? "";
  const formato = req.nextUrl.searchParams.get("formato");
  const pacote = formato === "plano" || formato === "zip";
  const tipo = pacote || req.nextUrl.searchParams.get("tipo") === "todos" ? "todos" : "individual";
  if (!uuidValido(galeria) || (!pacote && !arquivoValido(arquivo))) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const permitido = await consumirRateLimit(req, pacote ? "gallery_download_zip" : "gallery_download", galeria, 60, pacote ? 40 : tipo === "todos" ? 400 : 120);
  if (!permitido) return NextResponse.json({ error: "Muitas solicitações." }, { status: 429 });

  const supabase = createServiceClient();
  const { data: g } = await supabase.from("galerias")
    .select("id,user_id,titulo,visivel,projeto_id,watermark_ativo,watermark_texto,watermark_opacidade,tem_senha,link_ate,prova,etapa,entrega_publicada_em,download_ativo,download_individual,download_completo,download_tamanho,download_pin_hash")
    .eq("id", galeria).maybeSingle();
  if (!g || g.visivel === false) return NextResponse.json({ error: "Galeria não encontrada." }, { status: 404 });
  try {if((await galleryWatermark(supabase,g)).active)return NextResponse.json({error:"Downloads ficam disponíveis após a entrega."},{status:403});}catch{return NextResponse.json({error:"Não foi possível verificar a proteção."},{status:503});}
  if (dataCalendarioExpirada((g.link_ate as string | null) ?? null)) return NextResponse.json({ error: "Link expirado." }, { status: 403 });
  if (g.tem_senha && !(await gallerySession(req, supabase, galeria, g.projeto_id))) return NextResponse.json({ error: "Acesso à galeria necessário." }, { status: 401 });
  const etapa = String(g.etapa || (g.prova ? "prova" : "entrega"));
  if (g.prova && etapa !== "entrega") return NextResponse.json({ error: "Downloads ficam disponíveis após a entrega." }, { status: 403 });
  if (!g.download_ativo || (tipo === "todos" ? !g.download_completo : !g.download_individual)) return NextResponse.json({ error: "Este download não está habilitado." }, { status: 403 });
  if (g.download_pin_hash && !temAcessoDownload(req, galeria)) return NextResponse.json({ error: "PIN necessário.", pinNecessario: true }, { status: 401 });

  let variante: "principal" | "entrega";
  try { variante = await variantePublicaDaGaleria(supabase, g); }
  catch { return NextResponse.json({ error: "Não foi possível verificar os arquivos publicados." }, { status: 503 }); }
  const base = variante === "entrega" ? `${g.user_id}/${galeria}/entrega` : `${g.user_id}/${galeria}`;
  if (pacote) {
    const { data: catalogo, error } = await listarCatalogoGaleriaHibrido(supabase, String(g.user_id), galeria, variante);
    if (error || !catalogo) return NextResponse.json({error:"Não foi possível preparar as fotografias."},{status:503});
    if (!catalogo.length) return NextResponse.json({error:"Não há fotografias para baixar."},{status:404});
    const photos = catalogo.map(f=>({nome:f.nome,bytes:f.bytes===null?null:Number(f.bytes)}));
    try { for(const f of photos) safeZipName(f.nome); } catch {return NextResponse.json({error:"Há um nome de arquivo incompatível com ZIP. Contate o fotógrafo."},{status:422});}
    const version=galleryZipVersion(galeria,variante,photos);
    const bytes=galleryZipBytes(photos);
    const nomeBase=String(g.titulo||"Fotura").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,90)||"fotura";
    let nome=nomeBase+".zip";
    const parts=galleryZipParts(photos);
    if(photos.some(f=>f.bytes!==null&&f.bytes>ZIP_MAX_ENTRY_BYTES))return NextResponse.json({error:"Uma fotografia excede o limite de tamanho do arquivo individual."},{status:422});
    if(!process.env.FOTURA_ZIP_WORKER_URL || (process.env.FOTURA_ZIP_SECRET?.length??0)<32){
      return NextResponse.json({error:"Download temporariamente indisponível. Tente novamente em instantes."},{status:503});
    }
    if(formato==="plano"){
      return NextResponse.json({total:photos.length,bytes,nome,partes:parts.length,url:"/api/galeria/download?"+new URLSearchParams({galeria,formato:"zip",versao:version}).toString()},{headers:{"Cache-Control":"private, no-store"}});
    }
    if(req.nextUrl.searchParams.get("versao")!==version)return NextResponse.json({error:"As fotos mudaram. Prepare o download novamente."},{status:409});
    const part=req.nextUrl.searchParams.get("parte");
    if(part!==null){
      const index=Number(part)-1;
      if(!Number.isSafeInteger(index)||!parts[index])return NextResponse.json({error:"Parte inválida."},{status:400});

      nome=nomeBase+"-"+(index+1)+"-de-"+parts.length+".zip";
    }
    try {
      const worker=new URL(process.env.FOTURA_ZIP_WORKER_URL || "");
      if(worker.protocol!=="https:" || worker.username || worker.password)throw Error();
      const target=new URL("/zip",worker.origin);
      target.searchParams.set("ticket",issueZipTicket({
        owner:String(g.user_id),gallery:galeria,variant:variante,version,
        part:part===null?null:Number(part),name:nome
      },process.env.FOTURA_ZIP_SECRET || ""));
      return new Response(null,{status:303,headers:{
        Location:target.href,"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"
      }});
    } catch {
      return new Response("O download está indisponível. Volte à galeria e tente novamente.",{
        status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}
      });
    }
  }

  const tamanho = "original";
  const caminho = `${base}/${arquivo}`;
  let signedUrl: string | null;
  try {
    signedUrl = await signPrivateMediaUrl(supabase, "fotos", caminho, 5 * 60, arquivo);
  } catch {
    return NextResponse.json({ error: "Não foi possível preparar o download." }, { status: 503 });
  }
  if (!signedUrl) return NextResponse.json({ error: "Arquivo original não disponível." }, { status: 404 });

  if (tipo === "individual") {
    await supabase.from("produto_eventos").insert({
      user_id: g.user_id,
      evento: "gallery_download_single",
      rota: `/g/${galeria}`,
      entidade: "galeria",
      entidade_id: galeria,
      detalhes: { arquivo, tamanho, origem: "cliente" },
    });
  }

  return NextResponse.json({ url: signedUrl, nome: arquivo, tamanho }, { headers: { "Cache-Control": "no-store, private" } });
}

// Only the Worker can redeem an already authorized, short-lived download.
// Never accept storage paths or a part override from the caller.
export async function POST(req:NextRequest){
  const ticket=req.headers.get("x-zip-ticket")??"";
  const secret=process.env.FOTURA_ZIP_SECRET??"";
  let grant;
  try {
    const started=Number(req.headers.get("x-zip-started"));
    if(!checkManifestProof(req.headers.get("x-zip-proof")??"",ticket,secret,started))throw Error();
    grant=verifyZipTicket(ticket,secret,started);
  }catch{return new Response(null,{status:403});}
  const {gallery,owner,variant,version,part,name}=grant;
  try {
    const db=createServiceClient();
    const {data,error}=await listarCatalogoGaleriaHibrido(db,owner,gallery,variant);
    if(error||!data)throw Error();
    const all=data.map(f=>({nome:f.nome,bytes:f.bytes===null?null:Number(f.bytes)}));
    if(galleryZipVersion(gallery,variant,all)!==version)return new Response(null,{status:409});
    const range=part===null?null:galleryZipParts(all)[part-1];
    if(part!==null&&!range)return new Response(null,{status:400});
    const photos=range?all.slice(range.start,range.end):all;
    const prefix=owner+"/"+gallery+(variant==="entrega"?"/entrega/":"/");
    const keys=photos.map(f=>prefix+f.nome);
    const stored=await verifiedR2Keys(db,"fotos",keys);
    const legacy=keys.filter(key=>!stored.has(key));
    const urls:Record<string,string>={};
    for(let i=0;i<legacy.length;i+=200){
      Object.assign(urls,await signPrivateMediaUrls(db,"fotos",legacy.slice(i,i+200),600));
    }
    const files=photos.map((f,i)=>{
      const key=keys[i];
      if(!stored.has(key)&&!urls[key])throw Error();
      return {name:f.nome,bytes:f.bytes,key,legacy:urls[key]};
    });
    return NextResponse.json({name,files} satisfies ZipManifest,{headers:{"Cache-Control":"private, no-store"}});
  }catch{return new Response(null,{status:503});}
}
