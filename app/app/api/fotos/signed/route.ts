import {preservedCover} from "../../../../lib/preserved-cover.server";
import {galleryResponse} from "../../../../lib/large-gallery";
import { galleryWatermark } from "../../../../lib/gallery-watermark-policy.server";
import { protectedPhotoUrl } from "../../../../lib/gallery-watermark-config";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { gallerySession } from "../../../../lib/access-version.server";
import { temAcessoDownload } from "../../../../lib/gallery-download-access";
import { registrarErro } from "../../../../lib/observability";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { uuidValido } from "../../../../lib/validation";
import { dataCalendarioExpirada } from "../../../../lib/date-only";
import { planoFotura } from "../../../../lib/billing-plans";
import { heroPresetDataUrl, estiloHeroEfetivo } from "../../../../lib/gallery-hero";
import { ordenarFotos } from "../../../../lib/gallery-photo-order";
import { signPrivateMediaUrl, signPrivateMediaUrls } from "../../../../lib/media-storage";
import { listarCatalogoGaleriaHibrido } from "../../../../lib/gallery-media-catalog";
import { variantePublicaDaGaleria } from "../../../../lib/public-gallery-media-variant";
import { isR2ReadEnabled } from "../../../../lib/r2-storage";

export const dynamic = "force-dynamic";
const EXPIRA_SEG = 3600;
const LISTA_LOTE = 1000;
const ASSINATURA_LOTE = 200;
const CONCORRENCIA_ASSINATURA = 3;
const ORIGINAIS_PREASSINADOS_GRADE = 0;
const STATUS_COM_ACESSO = new Set(["active", "trialing", "past_due"]);

function json(data: unknown, status = 200, retryAfter?: number) {
  const headers: Record<string, string> = { "Cache-Control": "no-store, private" };
  if (retryAfter) headers["Retry-After"] = String(retryAfter);
  return NextResponse.json(data, { status, headers });
}

export async function GET(req: NextRequest) {
  const galeria = req.nextUrl.searchParams.get("galeria")?.trim();
  const modoParam = req.nextUrl.searchParams.get("modo")?.trim();
  const modo = modoParam === "originais" ? "originais" : modoParam === "completo" ? "completo" : "grade";
  const arquivo = req.nextUrl.searchParams.get("arquivo")?.trim() || null;
  if (!uuidValido(galeria)) return json({ error: "galeria inválida." }, 400);

  const permitido = await consumirRateLimit(req, arquivo ? "signed_gallery_file" : "signed_gallery_urls", galeria, 60, arquivo ? 120 : 40);
  if (!permitido) return json({ error: "Muitas solicitações. Aguarde um minuto." }, 429, 60);

  const supabase = createServiceClient();
  const { data: g, error: galleryError } = await supabase
    .from("galerias")
    .select("id,user_id,capa,visivel,link_ate,tem_senha,etapa,prova,entrega_publicada_em,ordem_fotos,revisao_sequencia,sequencia_principal,sequencia_entrega,download_ativo,download_tamanho,download_pin_hash,projeto_id,watermark_ativo,watermark_texto,watermark_opacidade")
    .eq("id", galeria)
    .maybeSingle();

  if (galleryError) {
    registrarErro("gallery.signed.lookup", req, galleryError, { galeria });
    return json({ error: "Não foi possível verificar a galeria." }, 500);
  }
  if (!g || g.visivel === false) return json({ error: "Galeria não encontrada." }, 404);
  const linkAte = (g.link_ate as string | null) ?? null;
  if (dataCalendarioExpirada(linkAte)) return json({ error: "Link expirado." }, 403);
  if (g.tem_senha && !(await gallerySession(req, supabase, galeria, g.projeto_id))) return json({ error: "Acesso à galeria necessário." }, 401);

  const dono = g.user_id as string;
  const etapa = (g.etapa as string | null) || (g.prova ? "prova" : "entrega");
  let variante: "principal" | "entrega";
  try { variante = await variantePublicaDaGaleria(supabase, { ...g, id: galeria }); }
  catch (error) {
    registrarErro("gallery.signed.variant", req, error, { galeria });
    return json({ error: "Não foi possível verificar a entrega publicada." }, 503);
  }
  const base = variante === "entrega" ? `${dono}/${galeria}/entrega` : `${dono}/${galeria}`;
  let protection;
  try { protection = await galleryWatermark(supabase,g); } catch { return json({error:"Não foi possível verificar a proteção da galeria."},503); }
  const originalHabilitado = !protection.active && (etapa === "entrega" || !g.prova || Boolean(g.entrega_publicada_em)) && Boolean(g.download_ativo);

  // Uma URL assinada da imagem original também permite salvá-la: manter PIN e
  // permissão de entrega no lightbox, não apenas no endpoint de download.
  if ((arquivo || modo === "originais" || modo === "completo") &&
      g.download_pin_hash && !temAcessoDownload(req, galeria)) {
    return json({ error: "PIN necessário para alta resolução." }, 401);
  }

  if (arquivo) {
    if (arquivo.includes("/") || arquivo.includes("\\") || arquivo === "." || arquivo === "..") {
      return json({ error: "Arquivo inválido." }, 400);
    }
    if (!originalHabilitado) {
      return json({ error: "Alta resolução não está habilitada para esta galeria." }, 403);
    }
    const caminho = `${base}/${arquivo}`;
    let signedUrl: string | null;
    try {
      signedUrl = await signPrivateMediaUrl(supabase, "fotos", caminho, EXPIRA_SEG);
    } catch (error) {
      registrarErro("gallery.signed.single", req, error, { galeria, arquivo });
      return json({ error: "Não foi possível assinar o arquivo." }, 503);
    }
    if (!signedUrl) return json({ error: "Arquivo não disponível." }, 404);
    return json({ nome: arquivo, url: signedUrl, etapa, watermarkProtected: false });
  }

  if ((modo === "originais" || modo === "completo") && !originalHabilitado) {
    return json({ error: "Originais não estão habilitados para esta galeria." }, 403);
  }

  const [{ data: perfil, error: profileError }, { data: assinatura, error: billingError }] = await Promise.all([
    supabase.from("perfis").select("hero_galeria_ativo,hero_galeria_estilo,hero_foto_capa_ativo,cor_hero,nome_estudio").eq("id", dono).maybeSingle(),
    supabase.from("assinaturas").select("plano_codigo,status").eq("user_id", dono).maybeSingle(),
  ]);
  if (profileError || billingError) {
    registrarErro("gallery.signed.identity", req, profileError || billingError, { galeria });
    return json({ error: "Não foi possível carregar a identidade da galeria." }, 500);
  }

  const status = (assinatura?.status as string | null) ?? "active";
  const plano = STATUS_COM_ACESSO.has(status)
    ? planoFotura((assinatura?.plano_codigo as string | null) ?? "sem_plano")
    : planoFotura("sem_plano");
  const usarHeroEstudio = Boolean(perfil?.hero_galeria_ativo) && plano.recursos.heroEstudio;
  const heroEstilo = estiloHeroEfetivo((perfil?.hero_galeria_estilo as string | null) ?? "premium", plano.recursos.heroPremiumTech);
  const heroCor = (perfil?.cor_hero as string | null) ?? "#0b0b1a";
  const saved = !plano.recursos.heroFotoGaleria && g.projeto_id ? await preservedCover(supabase,g.projeto_id,dono) : null;
  const capaPreservada = saved?.gallery_id === galeria;
  const usarFotoHero = capaPreservada || usarHeroEstudio && Boolean(perfil?.hero_foto_capa_ativo) && plano.recursos.heroFotoGaleria;

  type FotoListada={name:string;largura?:number;altura?:number;bytes?:number;thumbBytes?:number;mimeType?:string|null;criadoEm?:string|null};
  let lista:FotoListada[]=[];
  const { data: catalogo, error: catalogoError } = await listarCatalogoGaleriaHibrido(supabase, dono, galeria, variante, true);
  if (!catalogoError && Array.isArray(catalogo)) {
    lista = catalogo.map((item: {nome?:unknown;largura?:unknown;altura?:unknown;bytes?:unknown;thumb_bytes?:unknown;mime_type?:unknown;criado_em?:unknown}) => ({
      name: String(item.nome || ""),
      largura: typeof item.largura === "number" ? item.largura : undefined,
      altura: typeof item.altura === "number" ? item.altura : undefined,
      bytes: typeof item.bytes === "number" ? item.bytes : undefined,
      thumbBytes: typeof item.thumb_bytes === "number" ? item.thumb_bytes : undefined,
      mimeType: typeof item.mime_type === "string" ? item.mime_type : null,
      criadoEm: typeof item.criado_em === "string" ? item.criado_em : null,
    })).filter((item:FotoListada)=>Boolean(item.name));
  } else {
    registrarErro("gallery.signed.catalog_fallback", req, catalogoError || new Error("catalog unavailable"), { galeria, variante });
    // R2 is authoritative; a legacy-only listing can silently hide uploaded photos.
    if (isR2ReadEnabled()) return json({ error: "Não foi possível listar a galeria." }, 503);
    const seenPages=new Set<string>();
    let offset=0;
    while(true){
      const { data: arquivos, error: listError } = await supabase.storage.from("fotos").list(base, {
        limit: LISTA_LOTE,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (listError) {
        registrarErro("gallery.signed.storage_list", req, listError, { galeria });
        return json({ error: "Não foi possível listar a galeria." }, 500);
      }
      const pagina=arquivos??[];
      lista.push(...pagina.filter((item)=>item.id!==null&&item.name!=="thumbs"&&item.name!=="entrega").map((item)=>({name:item.name,criadoEm:item.created_at??null})));
      if(!pagina.length)break;
      if(seenPages.has(pagina[0].name))return json({error:"Catálogo alterado. Tente novamente."},503);
      seenPages.add(pagina[0].name);
      offset+=pagina.length;
    }
  }

  lista=ordenarFotos(lista,(g.ordem_fotos as string|null)??"upload",variante==="principal"?g.sequencia_principal:g.sequencia_entrega);

  if (lista.length === 0) {
    return json({ fotos: [], capaUrl: usarHeroEstudio ? heroPresetDataUrl(heroCor, heroEstilo) : null, etapa });
  }

  const capaFile = (g.capa as string | null) ?? null;
  const capaNome = saved && capaPreservada ? lista.find(f=>f.name===saved.filename)?.name : capaFile && lista.some((f) => f.name === capaFile) ? capaFile : lista[0]?.name;
  if(protection.active){
    const fotos=lista.map(f=>{const url=protectedPhotoUrl(galeria,f.name);return {nome:f.name,url,thumb:url,largura:f.largura,altura:f.altura,bytes:f.bytes,thumbBytes:f.thumbBytes,mimeType:f.mimeType};});
    const capaUrl=usarFotoHero&&capaNome?protectedPhotoUrl(galeria,capaNome):usarHeroEstudio?heroPresetDataUrl(heroCor,heroEstilo):null;
    return galleryResponse("fotos",{capaPreservada,revisaoSequencia:g.revisao_sequencia,capaUrl,etapa,modo,entregaPublicadaEm:g.entrega_publicada_em??null,watermarkProtected:true},fotos,async page=>page,req.signal);
  }

  const assinar = async (entrada: string[]) => {
    const caminhos = [...new Set(entrada)];
    const lotes: string[][] = [];
    for (let i = 0; i < caminhos.length; i += ASSINATURA_LOTE) lotes.push(caminhos.slice(i, i + ASSINATURA_LOTE));
    const mapa: Record<string, string> = {};
    let cursor = 0;
    let erroAssinatura: unknown = null;
    const worker = async () => {
      while (true) {
        const i = cursor++;
        if (i >= lotes.length || erroAssinatura) return;
        try {
          Object.assign(mapa, await signPrivateMediaUrls(supabase, "fotos", lotes[i], EXPIRA_SEG));
        } catch (error) {
          erroAssinatura = error;
          return;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCORRENCIA_ASSINATURA, Math.max(1, lotes.length)) }, () => worker()));
    return { mapa, erroAssinatura };
  };

  const cover=usarFotoHero&&capaNome?await assinar([base+"/thumbs/"+capaNome]):null;
  if(cover?.erroAssinatura)return json({error:"Não foi possível assinar a capa."},503);
  const mapa=cover?.mapa??{};
  const fotoCapaUrl = usarFotoHero && capaNome ? (mapa[`${base}/thumbs/${capaNome}`] ?? mapa[`${base}/${capaNome}`] ?? null) : null;
  const marcadorPreset = usarHeroEstudio ? `#fotura-hero-${heroEstilo}` : "";
  const capaUrl = usarFotoHero && fotoCapaUrl
    ? `${fotoCapaUrl}${marcadorPreset}`
    : usarHeroEstudio
      ? heroPresetDataUrl(heroCor, heroEstilo)
      : null;
  return galleryResponse("fotos",{capaPreservada,revisaoSequencia:g.revisao_sequencia,capaUrl, etapa, modo, entregaPublicadaEm:g.entrega_publicada_em??null, watermarkProtected: false },lista,async(page,start)=>{
  let caminhos: string[] = [];
  if (modo === "grade") {
    caminhos = page.map((f) => `${base}/thumbs/${f.name}`);
    caminhos.push(...page.slice(0, Math.max(0,ORIGINAIS_PREASSINADOS_GRADE-start)).map((f) => `${base}/${f.name}`));
  } else if (modo === "originais") {
    caminhos = page.map((f) => `${base}/${f.name}`);
  } else {
    for (const f of page) {
      caminhos.push(`${base}/${f.name}`);
      caminhos.push(`${base}/thumbs/${f.name}`);
    }
  }

  const assinaturaInicial = await assinar(caminhos);
  if (assinaturaInicial.erroAssinatura) {
    registrarErro("gallery.signed.sign_urls", req, assinaturaInicial.erroAssinatura, { galeria, modo });
    throw assinaturaInicial.erroAssinatura;
  }
  const mapa = assinaturaInicial.mapa;

  return page.map((f) => {
    const original = mapa[`${base}/${f.name}`] ?? "";
    const thumbAssinada = mapa[`${base}/thumbs/${f.name}`] ?? "";
    if (modo === "grade") {
      const preview = thumbAssinada || original;
      return { nome: f.name, url: preview, thumb: preview, largura:f.largura, altura:f.altura, bytes:f.bytes, mimeType:f.mimeType };
    }
    if (modo === "originais") {
      return { nome: f.name, url: original, thumb: original, largura:f.largura, altura:f.altura, bytes:f.bytes, mimeType:f.mimeType };
    }
    return { nome: f.name, url: original, thumb: thumbAssinada || original, largura:f.largura, altura:f.altura, bytes:f.bytes, mimeType:f.mimeType };
  });

  },req.signal);
}
