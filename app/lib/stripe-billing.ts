import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PlanoCodigo } from "./billing-plans";
import { BASE_PRICING_CURRENCY, PRICING_CURRENCIES, type PricingCurrency } from "./pricing-markets";

const STRIPE_API = "https://api.stripe.com/v1";

const STRIPE_PRICE_LIVE_POR_MOEDA: Partial<Record<PricingCurrency, Partial<Record<PlanoCodigo, string>>>> = {
  BRL: {
    essencial: "price_1UBZoTPNUFf8TwH8X6fqs6Dn",
    profissional: "price_1UBZoePNUFf8TwH8Y0V7IrQ6",
    studio: "price_1UBZorPNUFf8TwH83lW4zxAr",
  },
  USD: {
    essencial: "price_1UOb0UPNUFf8TwH8uM9cHstr",
    profissional: "price_1UOb0fPNUFf8TwH8ugYyTAVX",
    studio: "price_1UOb0jPNUFf8TwH8o3r1BYOi",
  },
  EUR: {
    essencial: "price_1UOb0dPNUFf8TwH8KesVyTdS",
    profissional: "price_1UOb0hPNUFf8TwH8VSvLnWjq",
    studio: "price_1UOb0kPNUFf8TwH86za76Etv",
  },
};

const STRIPE_PRICE_LEGACY_POR_PLANO: Partial<Record<PlanoCodigo, string[]>> = {
  essencial: ["price_1UAxnsPNUFf8TwH8rk19eNLO"],
  profissional: ["price_1UAxo1PNUFf8TwH8mtTjyndm"],
  studio: ["price_1UAxoxPNUFf8TwH8fnkLnqam"],
};

function stripeSecret() {
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secret) throw new Error("STRIPE_SECRET_KEY não configurada");
  return secret;
}

function stripeTestMode() {
  return stripeSecret().startsWith("sk_test_");
}

function priceEnv(plano: PlanoCodigo, currency: PricingCurrency) {
  const base = plano === "essencial"
    ? "STRIPE_PRICE_ESSENCIAL"
    : plano === "profissional"
      ? "STRIPE_PRICE_PROFISSIONAL"
      : plano === "studio"
        ? "STRIPE_PRICE_STUDIO"
        : null;
  if (!base) return null;
  const nome = currency === "BRL" ? base : `${base}_${currency}`;
  return process.env[nome]?.trim() || null;
}

export function stripePricePorPlano(
  plano: PlanoCodigo,
  currency: PricingCurrency = BASE_PRICING_CURRENCY,
): string | null {
  if (stripeTestMode()) return priceEnv(plano, currency);
  return STRIPE_PRICE_LIVE_POR_MOEDA[currency]?.[plano] ?? priceEnv(plano, currency);
}

export function planoPorStripePrice(priceId: string | null | undefined): PlanoCodigo | null {
  if (!priceId) return null;
  const planos: PlanoCodigo[] = ["essencial", "profissional", "studio"];
  for (const plano of planos) {
    for (const currency of PRICING_CURRENCIES) {
      if (stripePricePorPlano(plano, currency) === priceId) return plano;
    }
    if (STRIPE_PRICE_LEGACY_POR_PLANO[plano]?.includes(priceId)) return plano;
  }
  return null;
}

export function stripeWebhookSecret() {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET não configurada");
  return secret;
}

function adicionar(params: URLSearchParams, chave: string, valor: string | number | boolean | null | undefined) {
  if (valor === null || valor === undefined) return;
  params.append(chave, String(valor));
}

export async function stripeGet<T>(path: string, timeoutMs?: number): Promise<T> {
  const response = await fetch(`${STRIPE_API}${path}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${stripeSecret()}` },
    cache: "no-store",
    ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
  });
  const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
  if (!response.ok) throw new Error(payload?.error?.message || `Stripe HTTP ${response.status}`);
  return payload as T;
}

export async function stripePost<T>(path: string, campos: Record<string, string | number | boolean | null | undefined>, idempotencyKey?: string): Promise<T> {
  const body = new URLSearchParams();
  for (const [chave, valor] of Object.entries(campos)) adicionar(body, chave, valor);

  const response = await fetch(`${STRIPE_API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${stripeSecret()}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body,
    cache: "no-store",
  });

  const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
  if (!response.ok) {
    throw new Error(payload?.error?.message || `Stripe HTTP ${response.status}`);
  }
  return payload as T;
}

export function verificarAssinaturaStripe(payload: string, signatureHeader: string, secret: string, toleranciaSegundos = 300) {
  const partes = signatureHeader.split(",").map((item) => item.trim());
  const timestamp = partes.find((p) => p.startsWith("t="))?.slice(2);
  const assinaturas = partes.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!timestamp || !assinaturas.length) return false;

  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > toleranciaSegundos) return false;

  const esperado = createHmac("sha256", secret).update(`${timestamp}.${payload}`, "utf8").digest();
  return assinaturas.some((hex) => {
    try {
      const recebido = Buffer.from(hex, "hex");
      return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
    } catch {
      return false;
    }
  });
}

export type StripeCheckoutSession = {
  id: string;
  url: string | null;
  customer: string | null;
  subscription: string | null;
  client_reference_id: string | null;
  metadata?: Record<string, string>;
};

export type StripePortalSession = { id: string; url: string };

export type StripeSubscription = {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end: boolean;
  current_period_start?: number;
  current_period_end?: number;
  metadata?: Record<string, string>;
  items?: {
    data?: Array<{
      current_period_start?: number;
      current_period_end?: number;
      price?: { id?: string };
    }>;
  };
};

export function periodoAssinatura(subscription: StripeSubscription) {
  const item = subscription.items?.data?.[0];
  return {
    inicio: subscription.current_period_start ?? item?.current_period_start ?? null,
    fim: subscription.current_period_end ?? item?.current_period_end ?? null,
  };
}
