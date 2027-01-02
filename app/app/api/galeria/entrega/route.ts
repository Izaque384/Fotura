import { isProof, galleryStage } from "../../../../lib/delivery-state";
import { publicationDownloads } from "../../../../lib/published-downloads";
import {ordenarFotos} from "../../../../lib/gallery-photo-order";
import {galleryResponse} from "../../../../lib/large-gallery";
import { projectShareVersion } from "../../../../lib/project-share-version";
import { versionProjectShareUrl } from "../../../../lib/project-share-url";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { registrarErro } from "../../../../lib/observability";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { requisicaoMesmoOrigin } from "../../../../lib/request-security";
import { uuidValido } from "../../../../lib/validation";
import { planoEfetivoAssinatura } from "../../../../lib/billing-plans";
import { normalizeLocale, translate, withLocalePath } from "../../../../lib/i18n";
import { publicProjectRef } from "../../../../lib/project-links";
import { listarCatalogoGaleriaHibrido } from "../../../../lib/gallery-media-catalog";
import { signPrivateMediaUrls } from "../../../../lib/media-storage";

export const dynamic = "force-dynamic";

async function usuario(req: NextRequest) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const supabase = createServiceClient();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { supabase, user: data.user };
}

async function listarFinais(
  supabase: ReturnType<typeof createServiceClient>,
  userId: string,
  galeriaId: string
) {
  const { data, error } = await listarCatalogoGaleriaHibrido(supabase, userId, galeriaId, "entrega");
  if (error) throw error;
  return (data ?? []).map((item: { nome?: unknown }) => String(item.nome || "")).filter(Boolean);
}

export async function GET(req: NextRequest) {
  const auth = await usuario(req);
  if (!auth) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const galeria = req.nextUrl.searchParams.get("galeria")?.trim();
  if (!uuidValido(galeria)) return NextResponse.json({ error: "Galeria inválida." }, { status: 400 });

  const { data: g, error: galleryError } = await auth.supabase
    .from("galerias")
    .select("id,titulo,etapa,prova,cliente_id,link_ate,entrega_publicada_em,entrega_notificada_em,projeto_id,sequencia_entrega,ordem_fotos")
    .eq("id", galeria)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (galleryError) {
    registrarErro("gallery.delivery.lookup", req, galleryError, { galeria });
    return NextResponse.json({ error: "Não foi possível verificar a galeria." }, { status: 500 });
  }
  if (!g) return NextResponse.json({ error: "Galeria não encontrada." }, { status: 404 });

  const { data: selecao, error: selectionError } = await auth.supabase
    .from("selecoes")
    .select("fotos,finalizada")
    .eq("galeria", galeria)
    .maybeSingle();
  if (selectionError) {
    registrarErro("gallery.delivery.selection", req, selectionError, { galeria });
    return NextResponse.json({ error: "Não foi possível carregar a seleção da galeria." }, { status: 500 });
  }

  const { data: projeto } = g.projeto_id ? await auth.supabase.from("galeria_projetos").select("id,nome,slug,capa_galeria_id,capa_arquivo,abertura_config").eq("id", g.projeto_id).eq("user_id", auth.user.id).maybeSingle() : { data: null };

  let finais: string[] = [];
  try { finais = await listarFinais(auth.supabase, auth.user.id, galeria); }
  catch (error) {
    registrarErro("gallery.delivery.storage_list", req, error, { galeria });
    return NextResponse.json({ error: "Não foi possível carregar a entrega final." }, { status: 500 });
  }

  // Authorize once through galeria.user_id, then only sign filenames present
  // in this exact gallery. Verified R2 objects and legacy Supabase objects
  // are resolved per key by the server-side private media registry.
  const nomesSelecionados = Array.isArray(selecao?.fotos) ? selecao.fotos as string[] : [];
  let names:string[]=[];
  if (nomesSelecionados.length) {
    try {
      const { data: catalogo, error: catalogError } = await listarCatalogoGaleriaHibrido(
        auth.supabase, auth.user.id, galeria, "principal"
      );
      if (catalogError) throw catalogError;
      const allow = new Set((catalogo ?? []).map(item => String(item.nome || "")));
      names = [...new Set(nomesSelecionados.filter(nome =>
        typeof nome === "string" && /^[A-Za-z0-9._-]{1,230}$/.test(nome) &&
        nome !== "." && nome !== ".." && allow.has(nome)
      ))];
    } catch (error) {
      registrarErro("gallery.delivery.selected_sign", req, error, { galeria });
      return NextResponse.json({ error: "Não foi possível assinar a seleção privada." }, { status: 503 });
    }
  }

  return galleryResponse("selecionadas",{
    galeria: {
      id: g.id,
      titulo: (g.titulo as string) || "Galeria",
      etapa: galleryStage(g),
      prova: isProof(g),
      clienteId: (g.cliente_id as string | null) ?? null,
      linkAte: (g.link_ate as string | null) ?? null,
      entregaPublicadaEm: (g.entrega_publicada_em as string | null) ?? null,
      entregaNotificadaEm: (g.entrega_notificada_em as string | null) ?? null,
    },
    selecao: {
      fotos: (selecao?.fotos as string[]) ?? [],
      finalizada: Boolean(selecao?.finalizada),
    },
    finais: ordenarFotos(finais.map(name=>({name})),g.ordem_fotos,g.sequencia_entrega).map(f=>f.name),
    projeto: projeto ? { id: String(projeto.id), nome: String(projeto.nome || "Projeto"), publicRef: publicProjectRef(String(projeto.slug || "projeto"), String(projeto.id)), shareVersion: projectShareVersion(projeto) } : null,
  },names,async page=>{
    const keys=page.map(nome=>auth.user.id+"/"+galeria+"/"+nome);
    const urls=await signPrivateMediaUrls(auth.supabase,"fotos",keys,3600);
    return page.map((nome,i)=>{
      const url=urls[keys[i]];
      if(!url)throw new Error("Original indisponível.");
      return {nome,url};
    });
  },req.signal);
}

type Body = { galeria?: string; acao?: "iniciar" | "publicar" | "reabrir"; revisao?: string | null };

export async function POST(req: NextRequest) {
  if (!requisicaoMesmoOrigin(req)) {
    return NextResponse.json({ error: "Origem da requisição não permitida." }, { status: 403 });
  }

  const auth = await usuario(req);
  if (!auth) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  let body: Body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Requisição inválida." }, { status: 400 }); }

  const galeria = typeof body?.galeria === "string" ? body.galeria.trim() : "";
  if (!uuidValido(galeria) || (body.acao !== "iniciar" && body.acao !== "publicar" && body.acao !== "reabrir")) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const permitido = await consumirRateLimit(req, "gallery_delivery_write", `${auth.user.id}:${galeria}`, 10 * 60, 60);
  if (!permitido) {
    return NextResponse.json(
      { error: "Muitas alterações em pouco tempo. Aguarde alguns minutos." },
      { status: 429, headers: { "Retry-After": "600" } }
    );
  }

  if (body.acao === "reabrir") {
    if (body.revisao !== null && (typeof body.revisao !== "string" || !Number.isFinite(Date.parse(body.revisao)))) {
      return NextResponse.json({error:"Revisão inválida."},{status:400});
    }
    const {data,error} = await auth.supabase.rpc("fotura_reabrir_selecao", {
      p_gallery: galeria, p_owner: auth.user.id, p_revision: body.revisao,
    });
    if (error) {
      registrarErro("gallery.reopen", req, error, {galeria});
      return NextResponse.json({error:"Não foi possível reabrir a seleção. Atualize o projeto e tente novamente."},{status:500});
    }
    if (data === "ok") return NextResponse.json({ok:true, etapa:"prova"});
    const message = data === "pix" ? "A seleção tem um PIX pago, em conferência ou com código válido. Não é possível reabri-la."
      : data === "published" ? "A entrega já foi publicada. A seleção não pode ser reaberta."
      : "A seleção mudou ou está indisponível. Atualize o projeto.";
    return NextResponse.json({error:message},{status:409});
  }

  const { data: g, error: galleryError } = await auth.supabase
    .from("galerias")
    .select("id,titulo,etapa,prova,cliente_id,entrega_publicada_em,entrega_notificada_em,projeto_id")
    .eq("id", galeria)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (galleryError) {
    registrarErro("gallery.delivery.write_lookup", req, galleryError, { galeria, acao: body.acao });
    return NextResponse.json({ error: "Não foi possível verificar a galeria." }, { status: 500 });
  }
  if (!g) return NextResponse.json({ error: "Galeria não encontrada." }, { status: 404 });

  const etapa = galleryStage(g);

  if (body.acao === "iniciar") {
    if (etapa === "entrega") return NextResponse.json({ ok: true, etapa: "entrega" });
    const { data: selecao, error: selectionError } = await auth.supabase
      .from("selecoes")
      .select("finalizada,fotos")
      .eq("galeria", galeria)
      .maybeSingle();
    if (selectionError) {
      registrarErro("gallery.delivery.start_selection", req, selectionError, { galeria });
      return NextResponse.json({ error: "Não foi possível verificar a seleção da galeria." }, { status: 500 });
    }
    if (!selecao?.finalizada || !Array.isArray(selecao.fotos) || selecao.fotos.length === 0) {
      return NextResponse.json({ error: "O cliente ainda não finalizou uma seleção válida." }, { status: 409 });
    }
    if (etapa !== "selecao_finalizada" && etapa !== "preparando_entrega") {
      return NextResponse.json({ error: "Esta galeria ainda não está pronta para preparar a entrega." }, { status: 409 });
    }
    if (etapa === "preparando_entrega") return NextResponse.json({ ok: true, etapa });
    const { data: started, error } = await auth.supabase.from("galerias").update({ etapa: "preparando_entrega", prova: true })
      .eq("id", galeria).eq("user_id", auth.user.id).eq("etapa", g.etapa).is("entrega_publicada_em",null).select("id").maybeSingle();
    if (!error && !started) return NextResponse.json({error:"A etapa mudou. Atualize a galeria."},{status:409});
    if (error) {
      registrarErro("gallery.delivery.start_update", req, error, { galeria });
      return NextResponse.json({ error: "Não foi possível iniciar a preparação da entrega." }, { status: 500 });
    }
    const { error: analyticsError } = await auth.supabase.from("produto_eventos").insert({
      user_id: auth.user.id, evento: "delivery_started", rota: "/dashboard/entrega/" + galeria,
      entidade: "galeria", entidade_id: galeria, detalhes: { canal: "painel" },
    });
    if (analyticsError) console.error("[delivery] start analytics failed", { code: analyticsError.code, galeria });
    return NextResponse.json({ ok: true, etapa: "preparando_entrega" });
  }

  let finais: string[];
  try { finais = await listarFinais(auth.supabase, auth.user.id, galeria); }
  catch (error) {
    registrarErro("gallery.delivery.publish_storage", req, error, { galeria });
    return NextResponse.json({ error: "Não foi possível validar as fotos finais." }, { status: 500 });
  }
  if (!finais.length) return NextResponse.json({ error: "Envie pelo menos uma foto final antes de publicar." }, { status: 409 });
  if (etapa !== "preparando_entrega" && etapa !== "selecao_finalizada" && etapa !== "entrega") {
    return NextResponse.json({ error: "Esta galeria não está pronta para publicação final." }, { status: 409 });
  }

  const agora = new Date().toISOString();
  const primeiraPublicacao = etapa !== "entrega";
  // A concurrent reopen must invalidate a publication prepared from stale data.
  const publish = auth.supabase.from("galerias").update({
    etapa: "entrega",
    ...publicationDownloads(g.entrega_publicada_em, etapa),
    prova: false,
    storage_limpo: false,
    storage_limpo_em: null,
    entrega_publicada_em: g.entrega_publicada_em ?? agora,
  }).eq("id", galeria).eq("user_id", auth.user.id).eq("etapa", g.etapa);
  if (primeiraPublicacao) publish.is("entrega_publicada_em",null);
  const {data: published,error} = await publish.select("id").maybeSingle();
  if (!error && !published) return NextResponse.json({error:"A etapa mudou. Atualize a galeria antes de publicar."},{status:409});
  if (error) {
    registrarErro("gallery.delivery.publish_update", req, error, { galeria });
    return NextResponse.json({ error: "Não foi possível publicar a entrega." }, { status: 500 });
  }

  let clienteNotificado = Boolean(g.entrega_notificada_em);
  let emailPermitido = false;
  let avisoEmail = false;
  if (primeiraPublicacao) {
    try {
    const { error: analyticsError } = await auth.supabase.from("produto_eventos").insert({
      user_id: auth.user.id,
      evento: "delivery_published",
      rota: "/dashboard/entrega/" + galeria,
      entidade: "galeria",
      entidade_id: galeria,
      detalhes: { canal: "painel" },
    });
    if (analyticsError) console.error("[delivery] analytics failed", { code: analyticsError.code, galeria });
    } catch (error) {
      registrarErro("gallery.delivery.analytics", req, error, { galeria });
    }
  }

  try {
  // A entrega é permitida em todos os planos; notificações automáticas exigem acesso pago.
  const {data:assinaturaEmail,error:erroPlanoEmail}=await auth.supabase.from("assinaturas").select("plano_codigo,status").eq("user_id",auth.user.id).maybeSingle();
  if(erroPlanoEmail) registrarErro("gallery.delivery.billing",req,erroPlanoEmail,{galeria});
  emailPermitido=!erroPlanoEmail && planoEfetivoAssinatura(assinaturaEmail).recursos.envioEmail;
  if (emailPermitido && !clienteNotificado && g.cliente_id) {
    try {
      const [{ data: cliente }, { data: perfil }] = await Promise.all([
        auth.supabase.from("clientes").select("nome,email").eq("id", g.cliente_id).eq("user_id", auth.user.id).maybeSingle(),
        auth.supabase.from("perfis").select("nome_estudio,configs").eq("id", auth.user.id).maybeSingle(),
      ]);
      const apiKey = process.env.RESEND_API_KEY?.trim();
      const email = cliente?.email ? String(cliente.email) : "";
      if (apiKey && email) {
        const configs = perfil?.configs && typeof perfil.configs === "object" && !Array.isArray(perfil.configs)
          ? perfil.configs as Record<string, unknown>
          : {};
        const locale = normalizeLocale(configs.idioma ?? auth.user.user_metadata?.language ?? req.headers.get("x-fotura-locale"));
        const origin = (process.env.NEXT_PUBLIC_SITE_URL || "https://foturax.com.br").replace(/\/$/, "");
        const { data: projeto } = g.projeto_id ? await auth.supabase.from("galeria_projetos").select("id,nome,slug,capa_galeria_id,capa_arquivo,abertura_config").eq("id", g.projeto_id).eq("user_id", auth.user.id).maybeSingle() : { data: null };
        const refProjeto = projeto ? publicProjectRef(String(projeto.slug || "projeto"), String(projeto.id)) : null;
        const link = origin + withLocalePath(refProjeto && projeto ? versionProjectShareUrl("/p/" + refProjeto + "?pasta=" + galeria, projectShareVersion(projeto)) : "/g/" + galeria, locale);
        const estudio = String(perfil?.nome_estudio || "Fotura").replace(/[&<>'"]/g, "");
        const titulo = String(projeto?.nome || g.titulo || (locale === "en" ? "Your project" : locale === "es" ? "Tu proyecto" : "Seu projeto")).replace(/[&<>'"]/g, "");
        const nome = String(cliente?.nome || (locale === "en" ? "client" : locale === "es" ? "cliente" : "cliente")).replace(/[&<>'"]/g, "");
        const greeting = locale === "en" ? "Hello" : locale === "es" ? "Hola" : "Olá";
        const description = locale === "en"
          ? estudio + " published the final photos for <strong>" + titulo + "</strong>."
          : locale === "es"
            ? estudio + " publicó las fotos finales de <strong>" + titulo + "</strong>."
            : estudio + " publicou as fotos finais de <strong>" + titulo + "</strong>.";
        const html = '<!doctype html><html lang="' + (locale === "pt" ? "pt-BR" : locale) + '"><body style="margin:0;background:#f0edf7;font-family:Arial,sans-serif;color:#21253a"><div style="max-width:620px;margin:0 auto;padding:42px 20px"><div style="font-weight:800;letter-spacing:3px;margin-bottom:28px">FOTURA</div><div style="background:#faf8fd;border:1px solid #dcd6ee;border-radius:18px;padding:30px"><p style="margin:0 0 8px;color:#73758d;font-size:14px">' + greeting + ', ' + nome + '.</p><h1 style="font-size:25px;margin:0 0 12px">' + translate(locale,"Sua entrega está pronta") + '</h1><p style="color:#596079;line-height:1.6;margin:0 0 22px">' + description + '</p><a href="' + link + '" style="display:inline-block;background:linear-gradient(90deg,#1196fc,#5d0dfa);color:#fff;text-decoration:none;font-weight:700;padding:13px 20px;border-radius:11px">' + translate(locale,"Ver e baixar fotos") + '</a></div></div></body></html>';
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST", signal: AbortSignal.timeout(8000),
          headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: process.env.FOTURA_EMAIL_FROM?.trim() || "Fotura <galerias@foturax.com.br>",
            to: [email],
            subject: (locale === "en" ? "Your delivery is ready" : locale === "es" ? "Tu entrega está lista" : "Sua entrega está pronta") + " — " + titulo,
            html,
          }),
        });
        if (response.ok) {
          clienteNotificado = true;
          await auth.supabase.from("galerias").update({ entrega_notificada_em: agora }).eq("id", galeria).eq("user_id", auth.user.id);
        } else {
          registrarErro("gallery.delivery.email", req, new Error("Resend respondeu " + response.status), { galeria });
        }
      }
    } catch (notifyError) {
      registrarErro("gallery.delivery.email", req, notifyError, { galeria });
    }
  }

  avisoEmail = !clienteNotificado && (Boolean(erroPlanoEmail) || (emailPermitido && Boolean(g.cliente_id)));
  } catch (error) {
    registrarErro("gallery.delivery.afterPublish", req, error, { galeria });
    avisoEmail = !clienteNotificado && Boolean(g.cliente_id);
  }
  return NextResponse.json({ ok: true, etapa: "entrega", avisoEmail, quantidade: finais.length, clienteNotificado, emailDisponivelNoPlano: emailPermitido });
}
