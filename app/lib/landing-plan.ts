import { PLANOS_FOTURA, type PlanoCodigo } from "./billing-plans";

export function selectedPaidPlan(params: Pick<URLSearchParams, "getAll">) {
  const codes = params.getAll("plano");
  if (codes.length !== 1) return null;
  return Object.values(PLANOS_FOTURA).find(plan =>
    plan.codigo === codes[0] && (plan.precoMensalCentavos ?? 0) > 0
  ) ?? null;
}

export function subscriptionPath(code: PlanoCodigo) {
  return `/configuracoes?aba=planos&plano=${code}`;
}
