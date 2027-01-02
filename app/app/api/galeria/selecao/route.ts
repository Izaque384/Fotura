import { isProof } from "../../../../lib/delivery-state";
import {selectionBody,RequestBodyTooLargeError} from "../../../../lib/selection-body";
import { NextRequest, NextResponse } from "next/server";
import webpush from "web-push";
import { createServiceClient } from "../../../../lib/supabase-server";
import { gallerySession } from "../../../../lib/access-version.server";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { requisicaoMesmoOrigin } from "../../../../lib/request-security";
import { uuidValido } from "../../../../lib/validation";
import { dataCalendarioExpirada } from "../../../../lib/date-only";
import { listarCatalogoGaleriaHibrido } from "../../../../lib/gallery-media-catalog";

let webPushConfigurado = false;
function configurarWebPush() {
  if (webPushConfigurado) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(
    process.env.VAPID_EMAIL || "mailto:contato@fotura.com.br",
    publicKey,
    privateKey
  );
  webPushConfigurado = true;
  return true;
}

type Body = { galeria?: string; fotos?: unknown; finalizada?: unknown; comentarios?: unknown };

function nomeArquivoValido(valor: unknown): valor is string {
  return typeof valor === "string"
    && valor.length > 0
    && valor.length <= 300
    && !valor.includes("/")
    && !valor.includes("\\")
    && !/[\u0000-\u001f\u007f]/.test(valor);
}

function comentariosValidos(valor: unknown) {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const saida: Record<string, string> = Object.create(null);
  for (const [chave, texto] of Object.entries(valor as Record<string, unknown>)) {
    if (!nomeArquivoValido(chave) || typeof texto !== "string" || texto.length > 2000) return null;
    saida[chave] = texto;
  }
  return saida;
}

/** Fotos elegíveis na prova: catálogo privado do Storage legado + objetos
 * confirmados no Cloudflare R2. Nunca listar somente o Supabase Storage,
 * pois galerias novas existem exclusivamente no R2.
 */
async function nomesOriginaisGaleria(
  supabase: ReturnType<typeof createServiceClient>,
  userId: string,
  galeria: string
) {
  const { data, error } = await listarCatalogoGaleriaHibrido(
    supabase, userId, galeria, "principal"
  );
  return { nomes: data ? new Set(data.map(foto => foto.nome)) : null, error };
}

async function notificar(supabase: ReturnType<typeof createServiceClient>, userId: string, titulo: string, qtd: number) {
  if (!configurarWebPush()) return;
  const { data: subs } = await supabase.from("push_subscriptions").select("endpoint,p256dh,auth").eq("user_id", userId);
  if (!subs?.length) return;
  const payload = JSON.stringify({ titulo: "Seleção finalizada!", corpo: `O cliente finalizou a seleção de ${qtd} foto${qtd === 1 ? "" : "s"} na galeria "${titulo}".`, url: "/dashboard" });
  for (const sub of subs) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload);
    } catch (err: unknown) {
      if (err && typeof err === "object" && "statusCode" in err && (err as { statusCode: number }).statusCode === 410) {
        await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      }
    }
  }
}

export async function POST(req: NextRequest) {
  if (!requisicaoMesmoOrigin(req)) {
    return NextResponse.json({ error: "Origem da requisição não permitida." }, { status: 403 });
  }

  let body: Body;
  try { body = await selectionBody<typeof body>(req); } catch (e) {
    return NextResponse.json({error:e instanceof RequestBodyTooLargeError?"Dados muito grandes. Reduza o texto dos comentários.":"Dados inválidos."},{status:e instanceof RequestBodyTooLargeError?413:400});
  }
  const galeria = typeof body.galeria==="string"?body.galeria.trim():"";
  if (!uuidValido(galeria)) return NextResponse.json({ error: "galeria inválida." }, { status: 400 });
  if (!Array.isArray(body.fotos) || !body.fotos.every(nomeArquivoValido)) {
    return NextResponse.json({ error: "Seleção inválida." }, { status: 400 });
  }
  const fotos = Array.from(new Set(body.fotos as string[]));
  const finalizada = body.finalizada === true;
  const comentarios = comentariosValidos(body.comentarios ?? {});
  if (!comentarios) return NextResponse.json({ error: "Comentários inválidos." }, { status: 400 });

  const supabase = createServiceClient();
  const { data: g } = await supabase.from("galerias").select("projeto_id,user_id,titulo,prova,etapa,entrega_publicada_em,limite,prazo,link_ate,tem_senha,venda_extras_ativa,preco_foto_extra_centavos").eq("id", galeria).maybeSingle();
  if (!g) return NextResponse.json({ error: "Galeria não encontrada." }, { status: 404 });

  const permitido = await consumirRateLimit(req, "gallery_selection_write", galeria, 10 * 60, 180);
  if (!permitido) {
    return NextResponse.json(
      { error: "Muitas alterações em pouco tempo. Aguarde alguns minutos." },
      { status: 429, headers: { "Retry-After": "600" } }
    );
  }

  const linkAte = (g.link_ate as string | null) ?? null;
  if (dataCalendarioExpirada(linkAte)) return NextResponse.json({ error: "Link expirado." }, { status: 403 });
  if (g.tem_senha && !(await gallerySession(req, supabase, galeria, g.projeto_id))) return NextResponse.json({ error: "Acesso à galeria necessário." }, { status: 401 });
  if (!isProof(g)) return NextResponse.json({ error: "Esta galeria não está em modo prova." }, { status: 403 });
  const prazo = (g.prazo as string | null) ?? null;
  if (dataCalendarioExpirada(prazo)) return NextResponse.json({ error: "Prazo da seleção encerrado." }, { status: 403 });
  const limite = (g.limite as number) ?? 0;
  const vendaExtrasAtiva = Boolean(g.venda_extras_ativa && Number(g.preco_foto_extra_centavos ?? 0) >= 100);
  if (limite > 0 && fotos.length > limite && !vendaExtrasAtiva) return NextResponse.json({ error: "Limite de seleção excedido." }, { status: 400 });
  if (finalizada && limite > 0 && fotos.length > limite && vendaExtrasAtiva) return NextResponse.json({ error: "As fotos extras precisam ser pagas antes da finalização.", pagamentoNecessario: true }, { status: 402 });
  if (finalizada && fotos.length === 0) return NextResponse.json({ error: "Selecione ao menos uma foto." }, { status: 400 });

  const { data: anterior, error: readError } = await supabase.from("selecoes").select("finalizada").eq("galeria", galeria).maybeSingle();
  if (readError) return NextResponse.json({ error: "Não foi possível verificar a seleção." }, { status: 503 });
  if (anterior?.finalizada) return NextResponse.json({ error: "A seleção já foi finalizada." }, { status: 409 });

  // No fechamento, confirme no Storage que todos os nomes enviados pertencem realmente à galeria.
  // Validate large drafts too. The count only triggers verification, never rejection.
  if (finalizada || fotos.length + Object.keys(comentarios).length > 500) {
    const { nomes, error: storageError } = await nomesOriginaisGaleria(supabase, g.user_id as string, galeria);
    if (storageError || !nomes) {
      return NextResponse.json({ error: "Não foi possível validar as fotos da seleção." }, { status: 500 });
    }

    const referencias = new Set([...fotos, ...Object.keys(comentarios)]);
    if ([...referencias].some((nome) => !nomes.has(nome))) {
      return NextResponse.json({ error: "A seleção contém uma foto que não está mais disponível nesta galeria." }, { status: 400 });
    }
  }

  // A slow draft must never reopen a selection finalized by another request.
  const changes = { fotos, finalizada, comentarios, atualizado_em: new Date().toISOString() };
  const write = anterior
    ? supabase.from("selecoes").update(changes).eq("galeria", galeria).not("finalizada","is",true)
    : supabase.from("selecoes").insert({ galeria, ...changes });
  const { data: saved, error } = await write.select("galeria").maybeSingle();
  if (error?.code === "23505" || (!error && !saved)) {
    return NextResponse.json({ error: "A seleção mudou em outra sessão. Atualize a galeria." }, { status: 409 });
  }
  if (error) return NextResponse.json({ error: "Não foi possível salvar a seleção." }, { status: 500 });

  if (!anterior && fotos.length > 0) {
    await supabase.from("produto_eventos").insert({
      user_id: g.user_id,
      evento: "selection_started",
      rota: `/g/${galeria}`,
      entidade: "galeria",
      entidade_id: galeria,
      detalhes: { fotos: fotos.length },
    });
  }
  if (finalizada && !anterior?.finalizada) {
    await Promise.all([
      notificar(supabase, g.user_id as string, (g.titulo as string) || "Galeria", fotos.length),
      supabase.from("produto_eventos").insert({
        user_id: g.user_id,
        evento: "selection_finalized",
        rota: `/g/${galeria}`,
        entidade: "galeria",
        entidade_id: galeria,
        detalhes: { fotos: fotos.length, comentarios: Object.keys(comentarios).length },
      }),
    ]);
  }
  return NextResponse.json({ ok: true });
}
