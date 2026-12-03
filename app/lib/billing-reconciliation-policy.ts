import type { PlanoCodigo } from "./billing-plans";

export type AssinaturaPersistida = {
  plano_codigo: string;
  status: string;
  provedor: string | null;
  provedor_cliente_id: string | null;
  provedor_assinatura_id: string | null;
  periodo_inicio: string | null;
  periodo_fim: string | null;
  cancelar_no_fim: boolean;
  atualizado_em: string;
};

export type SubscriptionSnapshot = {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end: boolean;
  current_period_start?: number;
  current_period_end?: number;
  metadata?: Record<string, string>;
  items?: { data?: Array<{ current_period_start?: number; current_period_end?: number; price?: { id?: string } }> };
};

const COMERCIAIS = new Set(["essencial", "profissional", "studio"]);
const ACESSO = new Set(["active", "trialing", "past_due"]);

export function precisaReconciliar(a: AssinaturaPersistida, agora = Date.now()) {
  if (a.provedor !== "stripe" || !a.provedor_cliente_id) return false;
  return !a.provedor_assinatura_id || !COMERCIAIS.has(a.plano_codigo) ||
    a.status !== "active" || !a.periodo_fim || Date.parse(a.periodo_fim) <= agora;
}

export function decidirAssinatura(a: AssinaturaPersistida, userId: string, subs: SubscriptionSnapshot[], mapPrice: (price: string | null) => PlanoCodigo | null) {
  const candidatas = subs.filter(s => s.customer === a.provedor_cliente_id &&
    (!s.metadata?.fotura_user_id || s.metadata.fotura_user_id === userId));
  const vigentes = candidatas.filter(s => ACESSO.has(s.status));
  // Não adivinhar em caso de duplicidade, preço desconhecido ou vínculo conflitante.
  if (subs.some(s => ACESSO.has(s.status) && !candidatas.includes(s)) || vigentes.length > 1)
    throw new Error("Vínculo Stripe ambíguo");
  const vigente = vigentes[0];
  const s = vigente ?? candidatas.find(x => x.id === a.provedor_assinatura_id);
  if (!s) return null;
  if (s.status === "canceled") return {
    plano_codigo: "gratis", status: "active", provedor: "stripe",
    provedor_cliente_id: s.customer, provedor_assinatura_id: null,
    periodo_inicio: null, periodo_fim: null, cancelar_no_fim: false,
  };
  const item = s.items?.data?.[0];
  const plano = mapPrice(item?.price?.id ?? null);
  if (!plano || !COMERCIAIS.has(plano) || s.items?.data?.length !== 1)
    throw new Error("Preço Stripe não reconhecido");
  // Não concede plano novo com assinatura inicial incompleta ou inadimplente.
  if (!a.provedor_assinatura_id && !["active", "trialing"].includes(s.status)) return null;
  const iso = (epoch: number | undefined) => typeof epoch === "number" && epoch > 0 ? new Date(epoch * 1000).toISOString() : null;
  return {
    plano_codigo: plano, status: s.status, provedor: "stripe",
    provedor_cliente_id: s.customer, provedor_assinatura_id: s.id,
    periodo_inicio: iso(s.current_period_start ?? item?.current_period_start),
    periodo_fim: iso(s.current_period_end ?? item?.current_period_end),
    cancelar_no_fim: Boolean(s.cancel_at_period_end),
  };
}
