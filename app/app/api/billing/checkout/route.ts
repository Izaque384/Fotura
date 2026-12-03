import { NextRequest, NextResponse } from "next/server";
import { planoFotura, type PlanoCodigo } from "../../../../lib/billing-plans";
import { BASE_PRICING_CURRENCY, defaultPricingCurrencyForCountry, normalizePricingCurrency, pricingCurrencyIsActive } from "../../../../lib/pricing-markets";
import { registrarErro } from "../../../../lib/observability";
import { reconciliarAssinaturaStripe } from "../../../../lib/billing-reconciliation.server";
import { requisicaoMesmoOrigin } from "../../../../lib/request-security";
import { createServiceClient } from "../../../../lib/supabase-server";
import { stripePost, stripePricePorPlano, type StripeCheckoutSession } from "../../../../lib/stripe-billing";

export const dynamic = "force-dynamic";

const PLANOS_COMERCIAIS = new Set<PlanoCodigo>(["essencial", "profissional", "studio"]);

function bearer(req: NextRequest) {
  return req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;
}

export async function POST(req: NextRequest) {
  if (!requisicaoMesmoOrigin(req)) return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });

  const token = bearer(req);
  if (!token) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  const supabase = createServiceClient();
  const { data: auth, error: authError } = await supabase.auth.getUser(token);
  if (authError || !auth.user) return NextResponse.json({ error: "Não autorizado." }, { status: 401 });

  let body: { plano?: string; currency?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Payload inválido." }, { status: 400 }); }
  const planoCodigo = body.plano as PlanoCodigo | undefined;
  if (!planoCodigo || !PLANOS_COMERCIAIS.has(planoCodigo)) {
    return NextResponse.json({ error: "Plano inválido." }, { status: 400 });
  }
  const requestedCurrency = body.currency === undefined ? null : normalizePricingCurrency(body.currency);
  if (body.currency !== undefined && !requestedCurrency) {
    return NextResponse.json({ error: "Moeda inválida." }, { status: 400 });
  }
  const countryCode = req.headers.get("x-vercel-ip-country");
  const detectedCurrency = defaultPricingCurrencyForCountry(countryCode);
  const currency = countryCode ? detectedCurrency : requestedCurrency ?? BASE_PRICING_CURRENCY;
  if (!pricingCurrencyIsActive(currency)) {
    return NextResponse.json({ error: "Esta moeda ainda não está disponível para contratação." }, { status: 409 });
  }

  let priceId: string | null;
  try { priceId = stripePricePorPlano(planoCodigo, currency); }
  catch (error) {
    registrarErro("billing.checkout.price_config", req, error, { userId: auth.user.id, plano: planoCodigo, currency });
    return NextResponse.json({ error: "Checkout ainda não configurado no ambiente." }, { status: 503 });
  }
  if (!priceId) {
    return NextResponse.json({ error: "Preço Stripe deste plano e currency não está configurado para este ambiente." }, { status: 503 });
  }

  // Antes de abrir outro checkout, verificar se já existe assinatura na Stripe.
  try { await reconciliarAssinaturaStripe(supabase, auth.user.id, true); }
  catch (error) {
    registrarErro("billing.checkout.reconcile", req, error, { userId: auth.user.id });
    return NextResponse.json({ error: "Não foi possível conferir sua assinatura atual. Tente novamente em instantes." }, { status: 503 });
  }
  const { data: assinatura, error: assinaturaError } = await supabase
    .from("assinaturas")
    .select("plano_codigo,status,provedor,provedor_cliente_id,provedor_assinatura_id")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (assinaturaError) {
    registrarErro("billing.checkout.subscription_lookup", req, assinaturaError, { userId: auth.user.id });
    return NextResponse.json({ error: "Não foi possível preparar a contratação." }, { status: 500 });
  }
  if (!assinatura) return NextResponse.json({ error: "Assinatura não encontrada." }, { status: 404 });

  if (assinatura.plano_codigo === planoCodigo && ["active", "trialing", "past_due"].includes(assinatura.status)) {
    return NextResponse.json({ error: `O plano ${planoFotura(planoCodigo).nome} já é o plano atual.` }, { status: 409 });
  }

  if (assinatura.provedor === "stripe" && assinatura.provedor_assinatura_id && ["active", "trialing", "past_due"].includes(assinatura.status)) {
    return NextResponse.json({ error: "Sua assinatura já é gerenciada pela Stripe. Use a opção de gerenciar assinatura para alterar o plano." }, { status: 409, headers: { "X-Billing-Portal": "required" } });
  }

  try {
    let customerId = assinatura.provedor_cliente_id as string | null;
    if (!customerId) {
      const customer = await stripePost<{ id: string }>("/customers", {
        email: auth.user.email ?? undefined,
        "metadata[fotura_user_id]": auth.user.id,
      }, `fotura-customer-${auth.user.id}`);
      customerId = customer.id;

      const { error: customerSaveError } = await supabase.from("assinaturas").update({
        provedor: "stripe",
        provedor_cliente_id: customerId,
        atualizado_em: new Date().toISOString(),
      }).eq("user_id", auth.user.id);
      if (customerSaveError) throw customerSaveError;
    }

    const origem = req.nextUrl.origin;
    const session = await stripePost<StripeCheckoutSession>("/checkout/sessions", {
      mode: "subscription",
      customer: customerId,
      client_reference_id: auth.user.id,
      "line_items[0][price]": priceId,
      "line_items[0][quantity]": 1,
      success_url: `${origem}/dashboard/assinatura?checkout=success`,
      cancel_url: `${origem}/dashboard/assinatura?checkout=cancel`,
      "metadata[fotura_user_id]": auth.user.id,
      "metadata[plan_code]": planoCodigo,
      "metadata[billing_currency]": currency,
      "metadata[billing_country]": countryCode?.trim().toUpperCase() ?? "",
      "subscription_data[metadata][fotura_user_id]": auth.user.id,
      "subscription_data[metadata][plan_code]": planoCodigo,
      "subscription_data[metadata][billing_currency]": currency,
      "subscription_data[metadata][billing_country]": countryCode?.trim().toUpperCase() ?? "",
    });

    if (!session.url) throw new Error("Checkout Session sem URL");
    return NextResponse.json({ url: session.url }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    registrarErro("billing.checkout.create", req, error, { userId: auth.user.id, plano: planoCodigo, currency });
    const naoConfigurado = error instanceof Error && error.message.includes("STRIPE_SECRET_KEY");
    return NextResponse.json({ error: naoConfigurado ? "Checkout ainda não configurado no ambiente." : "Não foi possível iniciar o checkout." }, { status: naoConfigurado ? 503 : 502 });
  }
}
