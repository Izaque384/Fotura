import "server-only";
import { createHmac } from "node:crypto";
import webpush from "web-push";
import type { createServiceClient } from "./supabase-server";
import { pixOrderReference } from "./pix-display";

type DB = ReturnType<typeof createServiceClient>;
type Message = { title: string; body: string; path?: string; action?: string };
type Gallery = { id: string; user_id: string; cliente_id: string | null };

// Never turn a committed selection or PIX transition into an apparent failure.
// Provider errors may contain addresses, endpoints or message bodies.
async function attempt(channel: string, send: () => Promise<void>) {
  try {
    await send();
    return true;
  } catch {
    console.error("[fotura.notifications]", channel);
    return false;
  }
}

function escapeHtml(text: string) {
  return text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
    .replaceAll('"',"&quot;").replaceAll("'","&#39;");
}

async function mail(email: string, key: string, message: Message) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || !/^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/.test(email)) throw Error();
  const url = message.path ? "https://foturax.com.br" + message.path : "";
  const button = url ? `<a href="${escapeHtml(url)}" style="display:inline-block;background:#5d0dfa;color:white;text-decoration:none;font-weight:700;padding:13px 20px;border-radius:11px">${escapeHtml(message.action!)}</a>` : "";
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f0edf7;font-family:Arial,sans-serif;color:#21253a"><div style="max-width:620px;margin:auto;padding:42px 20px"><strong>FOTURA</strong><div style="background:#faf8fd;border:1px solid #dcd6ee;border-radius:18px;padding:30px;margin-top:28px"><h1 style="font-size:25px">${escapeHtml(message.title)}</h1><p style="color:#596079;line-height:1.6">${escapeHtml(message.body)}</p>${button}</div></div></body></html>`;
  const result = await fetch("https://api.resend.com/emails", {
    method: "POST", signal: AbortSignal.timeout(8000),
    headers: { Authorization: "Bearer " + apiKey, "Content-Type":"application/json", "Idempotency-Key": key },
    body: JSON.stringify({
      from: "Fotura <contato@foturax.com.br>", to: [email], subject: message.title,
      html, text: [message.title, message.body, url].filter(Boolean).join("\n\n"),
    }),
  });
  if (!result.ok || !(await result.json()).id) throw Error();
}

async function push(db: DB, owner: string, message: Message) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return;
  const { data, error } = await db.from("push_subscriptions").select("endpoint,p256dh,auth").eq("user_id", owner);
  if (error) throw Error();
  const payload = JSON.stringify({titulo:message.title, corpo:message.body, url:message.path});
  await Promise.all((data ?? []).map(sub => attempt("push.device", async () => {
    try {
      await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},payload,{
        timeout: 6000, vapidDetails:{subject:process.env.VAPID_EMAIL || "mailto:contato@foturax.com.br",publicKey,privateKey},
      });
    } catch (error) {
      if ((error as {statusCode?:number})?.statusCode !== 410) throw error;
      await db.from("push_subscriptions").delete().eq("user_id",owner).eq("endpoint",sub.endpoint);
    }
  })));
}

async function photographer(db: DB, owner: string, key: string, message: Message) {
  await Promise.all([
    attempt("push", () => push(db,owner,message)),
    attempt("photographer.email", async () => {
      const {data,error} = await db.auth.admin.getUserById(owner);
      if (error || data.user?.id !== owner || !data.user.email) throw Error();
      await mail(data.user.email,key,message);
    }),
  ]);
}

export function selectionFinished(db: DB, owner: string, gallery: string, title: string, count: number, revision: string) {
  return photographer(db,owner,`selection-${gallery}-${Date.parse(revision)}`,{
    title:"Seleção finalizada!",
    body:`O cliente escolheu ${count} ${count === 1 ? "foto" : "fotos"} na galeria “${title}”.`,
    path:"/dashboard/entrega/"+gallery, action:"Preparar entrega",
  });
}

export function pixReported(db: DB, owner: string, gallery: string, order: string, title: string) {
  return attempt("pix.reported", async () => {
    const {data:sale,error} = await db.from("vendas_fotos").select("qtd_extras,valor_total_centavos")
      .eq("id",order).eq("galeria",gallery).eq("fotografo_id",owner).eq("provedor","pix_direto").eq("status","pendente").maybeSingle();
    if (error || !sale) throw Error();
    const value = (sale.valor_total_centavos/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
    await photographer(db,owner,"pix-reported-"+order,{
      title:"PIX informado pelo cliente",
      body:`Galeria “${title}” · Pedido ${pixOrderReference(order).short} · ${sale.qtd_extras} ${sale.qtd_extras===1?"foto extra":"fotos extras"} · ${value}. Confira o recebimento no banco antes de aprovar.`,
      path:"/dashboard/vendas?filtro=pendente", action:"Conferir pagamento",
    });
  });
}

// Orders have no client column. Bind the address at creation without storing it
// in analytics. A later change of client or email requires manual contact.
async function recipient(db: DB, g: Gallery, order: string) {
  if (!g.cliente_id) throw Error();
  const {data,error} = await db.from("clientes").select("email").eq("id",g.cliente_id).eq("user_id",g.user_id).maybeSingle();
  const email = data?.email?.trim();
  if (error || !email) throw Error();
  const tag = createHmac("sha256",process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update(JSON.stringify(["pix-notification-v1",order,g.id,g.user_id,g.cliente_id,email])).digest("hex");
  return {email,tag};
}

export function bindPixRecipient(db: DB, g: Gallery, order: string) {
  if (!g.cliente_id) return;
  return attempt("pix.recipient",async () => {
    const {tag} = await recipient(db,g,order);
    const {error} = await db.from("produto_eventos").insert({
      user_id:g.user_id, evento:"pix_notification_recipient", entidade:"pedido_pix", entidade_id:order, detalhes:{tag},
    });
    if (error) throw Error();
  });
}

export function pixDecided(db: DB, owner: string, gallery: string, order: string, approved: boolean) {
  return attempt("pix.client",async () => {
    const {data:g,error} = await db.from("galerias").select("id,user_id,cliente_id,titulo")
      .eq("id",gallery).eq("user_id",owner).maybeSingle();
    if (error || !g) throw Error();
    const {email,tag} = await recipient(db,g,order);
    const {data:binding,error:lookup} = await db.from("produto_eventos").select("detalhes")
      .eq("user_id",owner).eq("evento","pix_notification_recipient").eq("entidade","pedido_pix").eq("entidade_id",order).maybeSingle();
    if (lookup || binding?.detalhes?.tag !== tag) throw Error();
    const next = approved
      ? "Sua seleção foi confirmada com as fotos extras. Aguarde o fotógrafo publicar a entrega final."
      : "O fotógrafo não confirmou o recebimento. Revise a seleção na galeria. Se já pagou, fale com o fotógrafo antes de tentar novamente.";
    await mail(email,"pix-decision-"+order,{
      title:approved ? "PIX aprovado" : "PIX recusado",
      body:`Galeria “${g.titulo || "Fotura"}” · Pedido ${pixOrderReference(order).short}. ${next}`,
    });
  });
}

// Approval also finalizes the selection inside pedido_pix, bypassing selection POST.
export function pixSelectionFinished(db: DB, owner: string, gallery: string, order: string) {
  return attempt("pix.selection", async () => {
    const {data:sale,error} = await db.from("vendas_fotos").select("fotos,pago_em")
      .eq("id",order).eq("galeria",gallery).eq("fotografo_id",owner).eq("provedor","pix_direto").eq("status","pago").maybeSingle();
    if (error || !sale?.pago_em || !Array.isArray(sale.fotos)) throw Error();
    const {data:g} = await db.from("galerias").select("titulo").eq("id",gallery).eq("user_id",owner).maybeSingle();
    if (!g) throw Error();
    await selectionFinished(db,owner,gallery,g.titulo || "Galeria",sale.fotos.length,sale.pago_em);
  });
}
