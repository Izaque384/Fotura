import { NextRequest, NextResponse } from "next/server";
import { stripeWebhookSecret, verificarAssinaturaStripe } from "../../../../lib/stripe-billing";
import { reconciliarAssinaturaStripe } from "../../../../lib/billing-reconciliation.server";
import { registrarErro } from "../../../../lib/observability";
import { createServiceClient } from "../../../../lib/supabase-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type StripeEvent = {
  id?: string;
  type?: string;
  account?: string;
  data?: { object?: { customer?: string | { id?: string }; mode?: string; metadata?: Record<string, string> } };
};

const EVENTOS = new Set([
  "checkout.session.completed", "checkout.session.async_payment_succeeded",
  "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted",
  "invoice.paid", "invoice.payment_failed",
]);

export async function POST(req: NextRequest) {
  const assinatura = req.headers.get("stripe-signature");
  if (!assinatura) return NextResponse.json({ error: "Assinatura Stripe ausente." }, { status: 400 });
  const payload = await req.text();
  let secret: string;
  try { secret = stripeWebhookSecret(); }
  catch (error) {
    registrarErro("billing.webhook.config", req, error);
    return NextResponse.json({ error: "Webhook não configurado." }, { status: 503 });
  }
  if (!verificarAssinaturaStripe(payload, assinatura, secret)) {
    return NextResponse.json({ error: "Assinatura Stripe inválida." }, { status: 400 });
  }
  let event: StripeEvent;
  try { event = JSON.parse(payload) as StripeEvent; }
  catch { return NextResponse.json({ error: "Evento inválido." }, { status: 400 }); }

  try {
    const objeto = event.data?.object;
    if (!event.type || !EVENTOS.has(event.type) || event.account || !objeto ||
        (event.type.startsWith("checkout.session.") && objeto.mode !== "subscription")) {
      return NextResponse.json({ received: true });
    }
    const customer = typeof objeto.customer === "string" ? objeto.customer : objeto.customer?.id;
    if (!customer) return NextResponse.json({ received: true });
    const db = createServiceClient();
    const { data, error } = await db.from("assinaturas").select("user_id")
      .eq("provedor", "stripe").eq("provedor_cliente_id", customer).maybeSingle();
    if (error) throw error;
    if (!data) {
      if (objeto.metadata?.fotura_user_id) throw new Error("Cliente Stripe Fotura sem vínculo persistido");
      return NextResponse.json({ received: true });
    }
    if (objeto.metadata?.fotura_user_id && objeto.metadata.fotura_user_id !== data.user_id)
      throw new Error("Usuário Stripe divergente");
    // Eventos são notificações, não a fonte do estado: ler o estado atual evita
    // que um evento antigo de falha/cancelamento reverta um pagamento posterior.
    await reconciliarAssinaturaStripe(db, data.user_id, true);
    return NextResponse.json({ received: true });
  } catch (error) {
    registrarErro("billing.webhook.process", req, error, { eventType: event.type ?? "unknown", eventId: event.id ?? "unknown" });
    return NextResponse.json({ error: "Falha ao processar evento." }, { status: 500 });
  }
}
