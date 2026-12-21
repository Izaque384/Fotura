import { galleryWatermark } from "../../../../lib/gallery-watermark-policy.server";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { temAcessoDownload } from "../../../../lib/gallery-download-access";
import { gallerySession } from "../../../../lib/access-version.server";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { uuidValido } from "../../../../lib/validation";
import { dataCalendarioExpirada } from "../../../../lib/date-only";
import { galleryZipParts, galleryZipBytes, galleryZipVersion, safeZipName, writeGalleryZip, ZIP_MAX_ENTRY_BYTES } from "../../../../lib/gallery-zip";
import { listarCatalogoGaleriaHibrido } from "../../../../lib/gallery-media-catalog";
import { signPrivateMediaUrls } from "../../../../lib/media-storage";
import { signPrivateMediaUrl } from "../../../../lib/media-storage";
import { variantePublicaDaGaleria } from "../../../../lib/public-gallery-media-variant";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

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
    let photos = catalogo.map(f=>({nome:f.nome,bytes:f.bytes===null?null:Number(f.bytes)}));
    try { for(const f of photos) safeZipName(f.nome); } catch {return NextResponse.json({error:"Há um nome de arquivo incompatível com ZIP. Contate o fotógrafo."},{status:422});}
    const version=galleryZipVersion(galeria,variante,photos);
    const bytes=galleryZipBytes(photos);
    const nomeBase=String(g.titulo||"Fotura").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,90)||"fotura";
    let nome=nomeBase+".zip";
    const parts=galleryZipParts(photos);
    if(photos.some(f=>f.bytes!==null&&f.bytes>ZIP_MAX_ENTRY_BYTES))return NextResponse.json({error:"Uma fotografia excede o limite de tamanho do arquivo individual."},{status:422});
    if(formato==="plano"){
      return NextResponse.json({total:photos.length,bytes,nome,partes:parts.length,url:"/api/galeria/download?"+new URLSearchParams({galeria,formato:"zip",versao:version}).toString()},{headers:{"Cache-Control":"private, no-store"}});
    }
    if(req.nextUrl.searchParams.get("versao")!==version)return NextResponse.json({error:"As fotos mudaram. Prepare o download novamente."},{status:409});
    const part=req.nextUrl.searchParams.get("parte");
    if(part!==null){
      const index=Number(part)-1;
      if(!Number.isSafeInteger(index)||!parts[index])return NextResponse.json({error:"Parte inválida."},{status:400});
      photos=photos.slice(parts[index].start,parts[index].end);
      nome=nomeBase+"-"+(index+1)+"-de-"+parts.length+".zip";
    }
    // Sign small batches as they are consumed, so long archives don't depend on stale links.
    let urls:Record<string,string>={};
    const batchSize=30;
    async function originalUrl(index:number){
      const key=base+"/"+photos[index].nome;
      if(index%batchSize===0||!urls[key]){
        const batch=photos.slice(index,index+batchSize).map(f=>base+"/"+f.nome);
        urls=await signPrivateMediaUrls(supabase,"fotos",batch,600);
        if(batch.some(k=>!urls[k]))throw new Error("Fotografia original indisponível.");
      }
      return urls[key];
    }
    const abort=new AbortController();
    const cancel=()=>abort.abort();
    if(req.signal.aborted)cancel();else req.signal.addEventListener("abort",cancel,{once:true});
    const iterator=writeGalleryZip(photos.map((f,index)=>({name:f.nome,bytes:f.bytes,open:async()=>{
      const url=await originalUrl(index);
      let response=await fetch(url,{cache:"no-store",signal:abort.signal});
      if([401,403].includes(response.status)){
        await response.body?.cancel();
        urls={};
        response=await fetch(await originalUrl(index),{cache:"no-store",signal:abort.signal});
      }
      if(!response.ok||!response.body)throw new Error("Fotografia original indisponível.");
      const length=Number(response.headers.get("content-length"));
      if(length>ZIP_MAX_ENTRY_BYTES){await response.body.cancel();throw new Error("Arquivo excede o limite.");}
      return response.body;
    }})),abort.signal);
    const cleanup=()=>req.signal.removeEventListener("abort",cancel);
    const stream=new ReadableStream<Uint8Array>({
      async pull(controller){
        try {const next=await iterator.next();if(next.done){cleanup();controller.close();}else controller.enqueue(next.value);}
        catch {cleanup();abort.abort();console.error("gallery.zip.stream_failed",{galeria});controller.error(new Error("Não foi possível concluir o ZIP."));}
      },
      async cancel(){cleanup();abort.abort();await iterator.return(undefined).catch(()=>{});}
    });
    return new Response(stream,{headers:{"Content-Type":"application/zip","Content-Disposition":'attachment; filename="'+nome+'"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, noarchive"}});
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
