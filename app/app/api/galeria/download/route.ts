import { galleryWatermark } from "../../../../lib/gallery-watermark-policy.server";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { temAcessoDownload } from "../../../../lib/gallery-download-access";
import { temAcessoGaleria } from "../../../../lib/gallery-access";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { uuidValido } from "../../../../lib/validation";
import { dataCalendarioExpirada } from "../../../../lib/date-only";
import { planGalleryZip, galleryZipVersion, safeZipName, writeGalleryZip, ZIP_MAX_BYTES } from "../../../../lib/gallery-zip";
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
    .select("id,user_id,visivel,projeto_id,watermark_ativo,watermark_texto,watermark_opacidade,tem_senha,link_ate,prova,etapa,entrega_publicada_em,download_ativo,download_individual,download_completo,download_tamanho,download_pin_hash")
    .eq("id", galeria).maybeSingle();
  if (!g || g.visivel === false) return NextResponse.json({ error: "Galeria não encontrada." }, { status: 404 });
  try {if((await galleryWatermark(supabase,g)).active)return NextResponse.json({error:"Downloads ficam disponíveis após a entrega."},{status:403});}catch{return NextResponse.json({error:"Não foi possível verificar a proteção."},{status:503});}
  if (dataCalendarioExpirada((g.link_ate as string | null) ?? null)) return NextResponse.json({ error: "Link expirado." }, { status: 403 });
  if (g.tem_senha && !temAcessoGaleria(req, galeria)) return NextResponse.json({ error: "Acesso à galeria necessário." }, { status: 401 });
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
    const volumes = planGalleryZip(photos);
    const version = galleryZipVersion(galeria,variante,photos);
    const nomeBase = "fotura-"+galeria.slice(0,8);
    const nomeVolume = (i:number) => nomeBase+(volumes.length>1?"-parte-"+(i+1)+"-de-"+volumes.length:"")+".zip";
    if(formato==="plano"){
      return NextResponse.json({total:photos.length,volumes:volumes.map((v,i)=>({
        numero:i+1,quantidade:v.photos.length,bytes:v.bytes,nome:nomeVolume(i),
        url:"/api/galeria/download?"+new URLSearchParams({galeria,formato:"zip",parte:String(i+1),versao:version}).toString()
      }))},{headers:{"Cache-Control":"private, no-store"}});
    }
    const parte=req.nextUrl.searchParams.get("parte")??"";
    const index=Number(parte)-1;
    if(req.nextUrl.searchParams.get("versao")!==version)return NextResponse.json({error:"As fotos mudaram. Prepare o download novamente."},{status:409});
    if(!/^\d{1,7}$/.test(parte)||!Number.isSafeInteger(index)||index<0||index>=volumes.length)return NextResponse.json({error:"Parte inválida."},{status:400});
    const volume=volumes[index];
    if(volume.bytes!==null&&volume.bytes>ZIP_MAX_BYTES)return NextResponse.json({error:"Um arquivo excede o limite do ZIP. Baixe-o individualmente."},{status:422});
    let urls:Record<string,string>;
    try { urls=await signPrivateMediaUrls(supabase,"fotos",volume.photos.map(f=>base+"/"+f.nome),300); }
    catch { return NextResponse.json({error:"Não foi possível preparar o ZIP."},{status:503}); }
    if(volume.photos.some(f=>!urls[base+"/"+f.nome]))return NextResponse.json({error:"Uma fotografia original está indisponível."},{status:503});
    const abort=new AbortController();
    const cancel=()=>abort.abort();
    if(req.signal.aborted)cancel();else req.signal.addEventListener("abort",cancel,{once:true});
    const iterator=writeGalleryZip(volume.photos.map(f=>({name:f.nome,open:async()=>{
      const response=await fetch(urls[base+"/"+f.nome],{cache:"no-store",signal:abort.signal});
      if(!response.ok||!response.body)throw new Error("Fotografia original indisponível.");
      const length=Number(response.headers.get("content-length"));
      if(length>ZIP_MAX_BYTES){await response.body.cancel();throw new Error("Arquivo excede o limite.");}
      return response.body;
    }})),abort.signal);
    const cleanup=()=>req.signal.removeEventListener("abort",cancel);
    const stream=new ReadableStream<Uint8Array>({
      async pull(controller){
        try {const next=await iterator.next();if(next.done){cleanup();controller.close();}else controller.enqueue(next.value);}
        catch {cleanup();abort.abort();console.error("gallery.zip.stream_failed",{galeria,parte:index+1});controller.error(new Error("Não foi possível concluir o ZIP."));}
      },
      async cancel(){cleanup();abort.abort();await iterator.return(undefined).catch(()=>{});}
    });
    return new Response(stream,{headers:{"Content-Type":"application/zip","Content-Disposition":'attachment; filename="'+nomeVolume(index)+'"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, noarchive"}});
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
