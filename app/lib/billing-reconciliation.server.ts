import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { stripeGet, planoPorStripePrice, type StripeSubscription } from "./stripe-billing";
import { decidirAssinatura, precisaReconciliar, type AssinaturaPersistida } from "./billing-reconciliation-policy";

const COLUNAS = "plano_codigo,status,provedor,provedor_cliente_id,provedor_assinatura_id,periodo_inicio,periodo_fim,cancelar_no_fim,atualizado_em";

export async function reconciliarAssinaturaStripe(db: SupabaseClient, userId: string, forcar = false) {
  // Leitura e escrita exclusivamente no servidor, a partir de um vínculo persistido.
  // CAS evita que uma leitura anterior sobrescreva uma atualização concorrente.
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const { data, error } = await db.from("assinaturas").select(COLUNAS).eq("user_id", userId).maybeSingle();
    if (error) throw error;
    const a = data as AssinaturaPersistida | null;
    if (!a || a.provedor !== "stripe" || !a.provedor_cliente_id) return;
    if (!forcar && !precisaReconciliar(a)) return;
    const lista = await stripeGet<{ data: StripeSubscription[]; has_more: boolean }>(
      `/subscriptions?customer=${encodeURIComponent(a.provedor_cliente_id)}&status=all&limit=100`, 8000,
    );
    if (!Array.isArray(lista.data) || lista.has_more) throw new Error("Lista Stripe incompleta");
    const patch = decidirAssinatura(a, userId, lista.data, planoPorStripePrice);
    if (!patch) return;
    // PostgreSQL pode devolver +00:00 em vez de Z; comparar datas pelo instante.
    if (Object.entries(patch).every(([k, v]) => {
      const anterior = a[k as keyof AssinaturaPersistida];
      return anterior === v || ((k === "periodo_inicio" || k === "periodo_fim") &&
        typeof anterior === "string" && typeof v === "string" && Date.parse(anterior) === Date.parse(v));
    })) return;
    const { data: updated, error: saveError } = await db.from("assinaturas").update({
      ...patch, atualizado_em: new Date().toISOString(),
    }).eq("user_id", userId).eq("provedor_cliente_id", a.provedor_cliente_id)
      .eq("atualizado_em", a.atualizado_em).select("user_id").maybeSingle();
    if (saveError) throw saveError;
    if (updated) return;
  }
  throw new Error("Assinatura alterada durante reconciliação; tente novamente");
}
