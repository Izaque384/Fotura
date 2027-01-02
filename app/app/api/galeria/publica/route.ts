import { isProof, galleryStage } from "../../../../lib/delivery-state";
import { latestPix } from "../../../../lib/pix-order.server";
import { planoFotura } from "../../../../lib/billing-plans";
import { estiloHeroEfetivo } from "../../../../lib/gallery-hero";
import { galleryWatermark } from "../../../../lib/gallery-watermark-policy.server";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { publicGalleryRef } from "../../../../lib/gallery-links";
import { gallerySession } from "../../../../lib/access-version.server";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { uuidValido } from "../../../../lib/validation";
import { dataCalendarioExpirada } from "../../../../lib/date-only";

export const dynamic = "force-dynamic";

function json(data: unknown, status = 200, retryAfter?: number) {
  const headers: Record<string, string> = { "Cache-Control": "no-store, private" };
  if (retryAfter) headers["Retry-After"] = String(retryAfter);
  return NextResponse.json(data, { status, headers });
}

export async function GET(req: NextRequest) {
  const galeria = req.nextUrl.searchParams.get("galeria")?.trim();
  if (!uuidValido(galeria)) return json({ error: "galeria inválida." }, 400);

  const permitido = await consumirRateLimit(req, "public_gallery_metadata", galeria, 60, 120);
  if (!permitido) return json({ error: "Muitas solicitações. Aguarde um minuto." }, 429, 60);

  const supabase = createServiceClient();
  const { data: g, error: galeriaError } = await supabase
    .from("galerias")
    .select("id,user_id,slug,titulo,capa,revisao_sequencia,visivel,prova,limite,prazo,link_ate,tem_senha,etapa,entrega_publicada_em,venda_extras_ativa,preco_foto_extra_centavos,download_ativo,download_individual,download_completo,download_tamanho,download_pin_hash,watermark_ativo,watermark_texto,watermark_opacidade,assistente_ativo,projeto_id")
    .eq("id", galeria)
    .maybeSingle();

  if (galeriaError) {
    console.error("[public-gallery] failed to load gallery metadata", {
      code: galeriaError.code,
      galeria,
    });
    return json({ error: "Não foi possível carregar a galeria." }, 500);
  }
  if (!g || g.visivel === false) return json({ error: "Galeria não encontrada." }, 404);

  // Publicada a entrega, a etapa final prevalece mesmo se configurações
  // do projeto tiverem regravado a flag legada de prova.
  const emProva = isProof(g);
  const linkAte = (g.link_ate as string | null) ?? null;
  const linkExpirado = dataCalendarioExpirada(linkAte);
  const protegida = Boolean(g.tem_senha);
  const desbloqueada = !protegida || (await gallerySession(req, supabase, galeria, g.projeto_id));

  const [{ data: perfil, error: perfilError }, { data: assinatura }, selecaoRes] = await Promise.all([
    supabase.from("perfis")
      .select("nome_estudio,logo_url,cor_hero,hero_galeria_ativo,hero_galeria_estilo")
      .eq("id", g.user_id).maybeSingle(),
    supabase.from("assinaturas").select("plano_codigo,status")
      .eq("user_id", g.user_id).maybeSingle(),
    emProva && desbloqueada && !linkExpirado
      ? supabase.from("selecoes").select("fotos,finalizada,comentarios").eq("galeria", galeria).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const recursos = planoFotura(["active","trialing","past_due"].includes(String(assinatura?.status ?? "active"))
    ? String(assinatura?.plano_codigo ?? "sem_plano") : "sem_plano").recursos;

  if (perfilError) {
    console.error("[public-gallery] failed to load studio profile", {
      code: perfilError.code,
      galeria,
    });
    return json({ error: "Não foi possível carregar a galeria." }, 500);
  }

  const planoPago = Boolean(
    assinatura &&
    ["active","trialing","past_due"].includes(String(assinatura.status)) &&
    ["legacy","essencial","profissional","studio"].includes(String(assinatura.plano_codigo))
  );
  const precoExtra = Number(g.preco_foto_extra_centavos ?? 0);
  const canView=emProva&&desbloqueada&&!linkExpirado;
  const pix=canView?await latestPix(supabase,galeria):null;
  const configured=canView&&g.venda_extras_ativa&&planoPago&&perfil?.nome_estudio
    ? (await supabase.from("pix_perfis").select("fotografo_id").eq("fotografo_id",g.user_id).maybeSingle()).data : null;
  const vendaExtrasAtiva = Boolean(
    g.venda_extras_ativa &&
    precoExtra >= 100 &&
    configured &&
    planoPago
  );

  let selecao: { fotos: string[]; finalizada: boolean; comentarios: Record<string, string> } | null = null;
  if (emProva && desbloqueada && !linkExpirado) {
    const { data: s, error: selecaoError } = selecaoRes;

    if (selecaoError) {
      console.error("[public-gallery] failed to load selection", {
        selectionCode: selecaoError.code,
        galeria,
      });
      return json({ error: "Não foi possível carregar a galeria." }, 500);
    }

    if (s) selecao = {
      fotos: (s.fotos as string[]) ?? [],
      finalizada: Boolean(s.finalizada),
      comentarios: (s.comentarios as Record<string, string>) ?? {},
    };
  }

  let protection;
  try { protection=await galleryWatermark(supabase,g); } catch { return json({error:"Não foi possível verificar a proteção da galeria."},503); }
  return json({
    galeria: {
      titulo: (g.titulo as string) || "Galeria",
      revisaoSequencia:g.revisao_sequencia,
      capa: (g.capa as string | null) ?? null,
      prova: emProva,
      limite: (g.limite as number) ?? 0,
      prazo: (g.prazo as string | null) ?? null,
      linkAte,
      temSenha: protegida,
      desbloqueada,
      linkExpirado,
      pix, vendaExtrasAtiva, extrasIndisponiveis: Boolean(canView && g.venda_extras_ativa && !vendaExtrasAtiva),
      precoFotoExtraCentavos: vendaExtrasAtiva ? precoExtra : null,
      etapa: galleryStage(g),
      entregaPublicadaEm: (g.entrega_publicada_em as string | null) ?? null,
      downloadAtivo: Boolean(g.download_ativo),
      downloadIndividual: Boolean(g.download_individual),
      downloadCompleto: Boolean(g.download_completo),
      downloadTamanho: "original",
      downloadPinNecessario: Boolean(g.download_pin_hash),
      watermarkAtivo: protection.active,
      watermarkTexto: protection.style.texto || null,
      watermarkOpacidade: protection.opacity,
      assistenteAtivo: Boolean(g.assistente_ativo),
      publicRef: publicGalleryRef(String(g.slug || "galeria"), String(g.id)),
    },
    perfil: perfil ? {
      nome: (perfil.nome_estudio as string | null) ?? null,
      logo: (perfil.logo_url as string | null) ?? null,
      cor: (perfil.cor_hero as string | null) ?? null,
      heroAtivo: Boolean(perfil.hero_galeria_ativo) && recursos.heroEstudio,
      heroEstilo: estiloHeroEfetivo(String(perfil.hero_galeria_estilo ?? "minimal"), recursos.heroPremiumTech),
    } : { nome: null, logo: null, cor: null, heroAtivo: false, heroEstilo: "premium" },
    selecao,
  });
}
