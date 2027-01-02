import { galleryStage } from "../../../../lib/delivery-state";
import {preservedCover} from "../../../../lib/preserved-cover.server";
import { accessVersion } from "../../../../lib/access-version.server";
import {mapMediaBatches} from "../../../../lib/batch-in-filter";
import {readAppearance} from "../../../../lib/gallery-appearance";
import { readEvent } from "../../../../lib/project-event";
import { projectShareVersion } from "../../../../lib/project-share-version";
import { isProtectedProof, protectedPhotoUrl, readWatermark } from "../../../../lib/gallery-watermark-config";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { resolvePublicProjectRef } from "../../../../lib/project-public-ref.server";
import { temAcessoProjeto } from "../../../../lib/project-access";
import { criarTokenGaleria, nomeCookieGaleria } from "../../../../lib/gallery-access";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { dataCalendarioExpirada } from "../../../../lib/date-only";
import { planoFotura } from "../../../../lib/billing-plans";
import { estiloHeroEfetivo, heroPresetDataUrl } from "../../../../lib/gallery-hero";
import { lerAbertura, caminhoVideoValido, VIDEO_ABERTURA_BUCKET, type FotoAberturaPublica } from "../../../../lib/cinematic-intro";
import { signPrivateMediaUrl, signPrivateMediaUrls } from "../../../../lib/media-storage";
import { listarCatalogoGaleriaHibrido } from "../../../../lib/gallery-media-catalog";
import { variantePublicaDaGaleria } from "../../../../lib/public-gallery-media-variant";
import { caminhoCapaAtual } from "../../../../lib/project-cover-path.server";

export const dynamic = "force-dynamic";

function baseJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store, private" } });
}

export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get("ref")?.trim() || "";
  if (!ref || ref.length > 220) return baseJson({ error: "Projeto inválido." }, 400);

  const resolvido = await resolvePublicProjectRef(ref);
  if (!resolvido) return baseJson({ error: "Projeto não encontrado." }, 404);

  const permitido = await consumirRateLimit(req, "public_project_metadata", resolvido.id, 60, 120);
  if (!permitido) return baseJson({ error: "Muitas solicitações. Aguarde um minuto." }, 429);

  const supabase = createServiceClient();
  const { data: p, error } = await supabase.from("galeria_projetos")
    .select("id,user_id,nome,descricao,slug,capa_galeria_id,capa_arquivo,modelo,prova,limite,prazo,link_ate,tem_senha,venda_extras_ativa,preco_foto_extra_centavos,download_ativo,download_individual,download_completo,download_tamanho,download_pin_hash,watermark_ativo,watermark_texto,watermark_opacidade,assistente_ativo,abertura_config")
    .eq("id", resolvido.id).maybeSingle();
  if (error || !p) return baseJson({ error: "Projeto não encontrado." }, 404);

  const linkAte = (p.link_ate as string | null) ?? null;
  const linkExpirado = dataCalendarioExpirada(linkAte);
  const protegida = Boolean(p.tem_senha);
  const version = protegida ? await accessVersion(supabase, resolvido.id) : null;
  const desbloqueada = !protegida || Boolean(version && temAcessoProjeto(req, resolvido.id, version));

  const [{ data: perfil }, { data: assinatura }, { data: pastas }] = await Promise.all([
    supabase.from("perfis").select("nome_estudio,logo_url,cor_hero,hero_galeria_ativo,hero_galeria_estilo,hero_foto_capa_ativo").eq("id", p.user_id).maybeSingle(),
    supabase.from("assinaturas").select("plano_codigo,status").eq("user_id", p.user_id).maybeSingle(),
    supabase.from("galerias").select("id,slug,titulo,capa,ordem,visivel,etapa,prova,entrega_publicada_em").eq("projeto_id", resolvido.id).eq("visivel", true).order("ordem", { ascending: true }).order("criado_em", { ascending: true }),
  ]);

  const statusAssinatura = String(assinatura?.status || "active");
  const plano = ["active","trialing","past_due"].includes(statusAssinatura)
    ? planoFotura((assinatura?.plano_codigo as string | null) ?? "sem_plano")
    : planoFotura("sem_plano");
  const heroCor = (perfil?.cor_hero as string | null) ?? "#F0EDF7";
  const usarHeroEstudio = Boolean(perfil?.hero_galeria_ativo) && plano.recursos.heroEstudio;
  const heroEstilo = estiloHeroEfetivo((perfil?.hero_galeria_estilo as string | null) ?? "minimal", plano.recursos.heroPremiumTech);
  const saved = !plano.recursos.heroFotoGaleria && desbloqueada && !linkExpirado && p.capa_arquivo
    ? await preservedCover(supabase,resolvido.id,p.user_id) : null;
  const capaPreservada = Boolean(saved && saved.gallery_id===p.capa_galeria_id && saved.filename===p.capa_arquivo);
  const usarFotoCapaPublica = capaPreservada || usarHeroEstudio && Boolean(perfil?.hero_foto_capa_ativo) && plano.recursos.heroFotoGaleria;

  const pastaProtegida=(id:string)=>{const g=(pastas??[]).find(g=>String(g.id)===id);return Boolean(g&&isProtectedProof({...g,watermark_ativo:p.watermark_ativo}));};
  let capaUrl: string | null = null;
  if (desbloqueada && !linkExpirado) {
    if (usarFotoCapaPublica && p.capa_galeria_id && p.capa_arquivo) {
      try {
      const caminhoCapa = await caminhoCapaAtual(
        supabase, String(p.user_id), String(p.capa_galeria_id), String(p.capa_arquivo)
      );
      if (caminhoCapa && (pastas??[]).some(g=>String(g.id)===String(p.capa_galeria_id))) capaUrl = pastaProtegida(String(p.capa_galeria_id))?protectedPhotoUrl(String(p.capa_galeria_id),String(p.capa_arquivo)):await signPrivateMediaUrl(supabase, "fotos", caminhoCapa, 60 * 60);
      } catch { capaUrl = null; }
    } else if (usarHeroEstudio && !usarFotoCapaPublica) {
      capaUrl = heroPresetDataUrl(heroCor, heroEstilo);
    }
  }

  const miniaturas = new Map<string, string | null>();
  const catalogosPublicos = new Map<string, { variante: "principal" | "entrega"; nomes: Set<string> }>();
  const arquivosPorGaleria = new Map<string, { nome: string; variante: "principal" | "entrega" }>();
  if (desbloqueada && !linkExpirado && (pastas?.length ?? 0) > 0) {
    try {
      await mapMediaBatches(pastas ?? [],async (galeria) => {
        const galeriaId = String(galeria.id);
        const variante = await variantePublicaDaGaleria(supabase, {
          ...galeria, id: galeriaId,
        });
        // Use the published catalog for selection deliveries. The proof cover
        // may no longer be among the 28 final images, so prefer a final image.
        const { data: catalogo, error: erroCatalogo } = await listarCatalogoGaleriaHibrido(
          supabase, String(p.user_id), galeriaId, variante
        );
        if (erroCatalogo) throw erroCatalogo;
        const nomes = (catalogo ?? []).map(foto => String(foto.nome || "")).filter(Boolean);
        catalogosPublicos.set(galeriaId, { variante, nomes: new Set(nomes) });
        const capaAntiga = typeof galeria.capa === "string" ? galeria.capa : "";
        const nome = capaAntiga && nomes.includes(capaAntiga) ? capaAntiga : nomes[0];
        if (nome) arquivosPorGaleria.set(galeriaId, { nome, variante });
      });
    } catch {
      return baseJson({ error: "Não foi possível verificar as miniaturas publicadas." }, 503);
    }

    const caminhos: string[] = [];
    for (const [galeriaId, { nome, variante }] of arquivosPorGaleria) {
      const base = `${p.user_id}/${galeriaId}${variante === "entrega" ? "/entrega" : ""}`;
      if(!pastaProtegida(galeriaId))caminhos.push(`${base}/thumbs/${nome}`);
    }
    const signed:Record<string,string>={};
    for(let i=0;i<caminhos.length;i+=200)Object.assign(signed,await signPrivateMediaUrls(supabase,"fotos",caminhos.slice(i,i+200),3600));
    const mapa = new Map(Object.entries(signed));
    for (const [galeriaId, { nome, variante }] of arquivosPorGaleria) {
      const base = `${p.user_id}/${galeriaId}${variante === "entrega" ? "/entrega" : ""}`;
      miniaturas.set(galeriaId, pastaProtegida(galeriaId)?protectedPhotoUrl(galeriaId,nome):mapa.get(`${base}/thumbs/${nome}`) ?? null);
    }
  }

  if(!capaPreservada && usarFotoCapaPublica && desbloqueada && !linkExpirado && !capaUrl){
    capaUrl=(pastas??[]).map(g=>miniaturas.get(String(g.id))).find(Boolean)??heroPresetDataUrl(heroCor,heroEstilo);
  }
  // Nunca assinar ou revelar fotografias antes da senha e da validade do link.
  // Também não exibir arquivos de pastas que foram ocultadas após a configuração.
  const abertura = lerAbertura(p.abertura_config);
  const fotosAbertura: FotoAberturaPublica[] = [];
  if (abertura.ativo && desbloqueada && !linkExpirado) {
    const candidatas = abertura.fotos.filter(foto => catalogosPublicos.get(foto.pastaId)?.nomes.has(foto.arquivo));
    if (candidatas.length) {
      const caminhos = candidatas.map((foto) => {
        const variante = catalogosPublicos.get(foto.pastaId)!.variante;
        return `${p.user_id}/${foto.pastaId}${variante === "entrega" ? "/entrega" : ""}/thumbs/${foto.arquivo}`;
      });
      const livres=caminhos.filter((_,i)=>!pastaProtegida(candidatas[i].pastaId));
      const urls = new Map(Object.entries(await signPrivateMediaUrls(supabase, "fotos", livres, 10 * 60)));
      for (let i = 0; i < candidatas.length; i++) {
        const foto = candidatas[i];
        const url = pastaProtegida(foto.pastaId)?protectedPhotoUrl(foto.pastaId,foto.arquivo):urls.get(caminhos[i]);
        if (url) fotosAbertura.push({ ...foto, url });
      }
    }
  }
  let videoUrl: string | null = null;
  if (abertura.ativo && abertura.fundo === "video" && desbloqueada && !linkExpirado &&
      caminhoVideoValido(abertura.video) && abertura.video.startsWith(`${p.user_id}/${p.id}/`)) {
    videoUrl = await signPrivateMediaUrl(supabase, VIDEO_ABERTURA_BUCKET, abertura.video, 10 * 60);
  }
  // Se a entrega foi substituída, usar uma miniatura da publicação atual
  // como reserva do vídeo; nunca voltar à prova privada.
  if (videoUrl && fotosAbertura.length === 0) {
    for (const pasta of pastas ?? []) {
      const id = String(pasta.id);
      const url = miniaturas.get(id);
      const foto = arquivosPorGaleria.get(id);
      if (url && foto) { fotosAbertura.push({ pastaId: id, arquivo: foto.nome, url }); break; }
    }
  }
  const aberturaPublica = {
    ...abertura,
    ativo: abertura.ativo && desbloqueada && !linkExpirado && (fotosAbertura.length > 0 || Boolean(videoUrl)),
    video: null, // Nunca expor o caminho interno do armazenamento.
    fotos: fotosAbertura,
    videoUrl,
  };

  const response = baseJson({
    projeto: {
      id: String(p.id),
      nome: String(p.nome || "Projeto"),
      descricao: (p.descricao as string | null) ?? null,
      publicRef: resolvido.publicRef,
      shareVersion: projectShareVersion(p),
      modelo: p.modelo ?? null,
      appearance: readAppearance(p.abertura_config),
      evento: desbloqueada && !linkExpirado ? readEvent(p.abertura_config) : null,
      heroEstilo: usarHeroEstudio ? heroEstilo : null,
      capaUrl, capaPreservada,
      prova: Boolean(p.prova),
      limite: Number(p.limite ?? 0),
      prazo: (p.prazo as string | null) ?? null,
      linkAte,
      temSenha: protegida,
      desbloqueado: desbloqueada,
      linkExpirado,
      vendaExtrasAtiva: Boolean(p.venda_extras_ativa),
      precoFotoExtraCentavos: (p.preco_foto_extra_centavos as number | null) ?? null,
      downloadAtivo: Boolean(p.download_ativo),
      downloadIndividual: Boolean(p.download_individual),
      downloadCompleto: Boolean(p.download_completo),
      downloadTamanho: "original",
      downloadPinNecessario: Boolean(p.download_pin_hash),
      watermarkAtivo: Boolean(p.watermark_ativo),
      watermarkTexto: readWatermark(p.watermark_texto).texto || null,
      watermarkOpacidade: Number(p.watermark_opacidade ?? 22),
      assistenteAtivo: Boolean(p.assistente_ativo),
      abertura: aberturaPublica,
    },
    perfil: perfil ? {
      nome: (perfil.nome_estudio as string | null) ?? null,
      logo: (perfil.logo_url as string | null) ?? null,
      cor: (perfil.cor_hero as string | null) ?? null,
    } : { nome: null, logo: null, cor: null },
    pastas: desbloqueada && !linkExpirado ? (pastas ?? []).map((g) => ({
      id: String(g.id),
      titulo: String(g.titulo || "Galeria"),
      ordem: Number(g.ordem ?? 0),
      etapa: galleryStage(g),
      thumbnailUrl: miniaturas.get(String(g.id)) ?? null,
    })) : [],
  });

  if (version && desbloqueada) {
    for (const pasta of pastas ?? []) {
      const token = criarTokenGaleria(String(pasta.id), version);
      response.cookies.set(nomeCookieGaleria(String(pasta.id)), token.valor, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: token.maxAge,
      });
    }
  }
  return response;
}
