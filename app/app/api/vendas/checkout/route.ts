import { bindPixRecipient, pixReported, pixDecided, pixSelectionFinished } from "../../../../lib/client-notifications.server";
import { isProof } from "../../../../lib/delivery-state";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { listarCatalogoGaleriaHibrido } from "../../../../lib/gallery-media-catalog";
import { pixPayload } from "../../../../lib/pix";
import { latestPix } from "../../../../lib/pix-order.server";
import { gallerySession } from "../../../../lib/access-version.server";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { requisicaoMesmoOrigin } from "../../../../lib/request-security";
import { uuidValido } from "../../../../lib/validation";
import { dataCalendarioExpirada } from "../../../../lib/date-only";

export const dynamic = "force-dynamic";

type Body = { galeria?: string; acao?: string; pedido?: string; fotos?: string[]; preco?:number };

export async function POST(req: NextRequest) {
  if (!requisicaoMesmoOrigin(req)) return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  let body: Body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Requisição inválida." }, { status: 400 }); }
  const galeria = typeof body?.galeria==="string"?body.galeria.trim():"";
  if (!uuidValido(galeria)) return NextResponse.json({ error: "Galeria inválida." }, { status: 400 });

  const permitido = await consumirRateLimit(req, "gallery_extra_checkout", galeria, 10 * 60, 20);
  if (!permitido) return NextResponse.json({ error: "Muitas tentativas de pagamento. Aguarde alguns minutos." }, { status: 429 });

  const supabase = createServiceClient();
  const { data: g } = await supabase.from("galerias")
    .select("projeto_id,id,user_id,titulo,etapa,entrega_publicada_em,visivel,prova,limite,prazo,link_ate,tem_senha,cliente_id,venda_extras_ativa,preco_foto_extra_centavos")
    .eq("id", galeria).maybeSingle();
  if (!g||g.visivel===false) return NextResponse.json({ error: "Galeria não encontrada." }, { status: 404 });
  if (!isProof(g)) return NextResponse.json({ error: "Esta galeria não está em modo prova." }, { status: 403 });

  const linkAte = g.link_ate as string | null;
  if (dataCalendarioExpirada(linkAte)) return NextResponse.json({ error: "Link expirado." }, { status: 403 });

  if (g.tem_senha && !(await gallerySession(req, supabase, galeria, g.projeto_id))) return NextResponse.json({ error: "Acesso à galeria necessário." }, { status: 401 });

  const acao=body.acao??"criar";
  const conflict=()=>NextResponse.json({error:"O pedido ou a seleção mudou. Atualize a galeria para conferir."},{status:409});
  if(acao!=="criar"){
    if(!["informar","cancelar"].includes(acao)||!uuidValido(body.pedido))return conflict();
    const {data,error}=await supabase.rpc("pedido_pix",{gid:galeria,acao,pedido:body.pedido,dono:null,codigo:null,chave_atual:null,preco:null,quantidade:null,escolhas:null});
    if(error||!data)return conflict();
    if (acao === "informar") await pixReported(supabase,g.user_id,galeria,data,g.titulo || "Galeria");
    return NextResponse.json({pix:await latestPix(supabase,galeria)});
  }
  if(dataCalendarioExpirada(g.prazo))return NextResponse.json({error:"Prazo da seleção encerrado."},{status:403});
  const limite = Number(g.limite ?? 0);
  const preco = Number(g.preco_foto_extra_centavos ?? 0);
  if (!g.venda_extras_ativa || limite <= 0 || preco < 100) {
    return NextResponse.json({ error: "Venda de fotos extras não está disponível nesta galeria." }, { status: 409 });
  }

  const [{ data: assinatura }, { data: perfil }, { data: selecao }, { data: studio }] = await Promise.all([
    supabase.from("assinaturas").select("plano_codigo,status").eq("user_id", g.user_id).maybeSingle(),
    supabase.from("pix_perfis").select("chave").eq("fotografo_id", g.user_id).maybeSingle(),
    supabase.from("selecoes").select("fotos,finalizada,comentarios").eq("galeria", galeria).maybeSingle(),
    supabase.from("perfis").select("nome_estudio").eq("id",g.user_id).maybeSingle(),
  ]);

  const planoPago = Boolean(
    assinatura &&
    ["active","trialing","past_due"].includes(String(assinatura.status)) &&
    ["legacy","essencial","profissional","studio"].includes(String(assinatura.plano_codigo))
  );
  if (!planoPago) return NextResponse.json({ error: "As fotos extras estão indisponíveis no momento." }, { status: 409 });
  if (!selecao || selecao.finalizada) return NextResponse.json({ error: "Esta seleção não está disponível para compra." }, { status: 409 });

  const fotos = Array.from(new Set((selecao.fotos as string[]) ?? []));
  const extras = Math.max(0, fotos.length - limite);
  if (extras <= 0) return NextResponse.json({ error: "Não há fotos extras nesta seleção." }, { status: 409 });

  if(!perfil?.chave||!studio?.nome_estudio)return NextResponse.json({error:"As fotos extras estão indisponíveis no momento."},{status:409});
  if(body.preco!==preco||JSON.stringify(body.fotos)!==JSON.stringify(fotos))return conflict();
  const catalog=await listarCatalogoGaleriaHibrido(supabase,g.user_id,galeria,"principal");
  if(catalog.error||!catalog.data)return NextResponse.json({error:"Não foi possível verificar as fotos."},{status:503});
  const available=new Set(catalog.data.map(f=>f.nome));
  if(fotos.some(f=>!available.has(f)))return conflict();
  const pedido=crypto.randomUUID();
  let codigo:string;
  try {codigo=pixPayload(perfil.chave,extras*preco,studio.nome_estudio,pedido)}
  catch{return NextResponse.json({error:"As fotos extras estão indisponíveis no momento."},{status:409})}
  const {data,error}=await supabase.rpc("pedido_pix",{gid:galeria,acao,pedido,dono:null,codigo,chave_atual:perfil.chave,preco,quantidade:extras,escolhas:fotos});
  if(error||!data)return conflict();
  await bindPixRecipient(supabase,g,data);
  return NextResponse.json({pix:await latestPix(supabase,galeria)});
}

export async function PATCH(req:NextRequest){
  if(!requisicaoMesmoOrigin(req))return NextResponse.json({error:"Origem inválida."},{status:403});
  const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const db=createServiceClient();
  const user=token?(await db.auth.getUser(token)).data.user:null;
  if(!user)return NextResponse.json({error:"Sessão expirada."},{status:401});
  const body=await req.json().catch(()=>null);
  if(!uuidValido(body?.galeria)||!uuidValido(body?.pedido)||!["aprovar","recusar"].includes(body?.acao))
    return NextResponse.json({error:"Dados inválidos."},{status:400});
  const {data,error}=await db.rpc("pedido_pix",{gid:body.galeria,acao:body.acao,pedido:body.pedido,dono:user.id,codigo:null,chave_atual:null,preco:null,quantidade:null,escolhas:null});
  if(error||!data)return NextResponse.json({error:"Pedido indisponível ou já conferido. Atualize a lista."},{status:409});
  const approved = body.acao === "aprovar";
  const [clienteAvisado] = await Promise.all([
    pixDecided(db,user.id,body.galeria,data,approved),
    approved ? pixSelectionFinished(db,user.id,body.galeria,data) : undefined,
  ]);
  return NextResponse.json({ok:true,clienteAvisado});
}
