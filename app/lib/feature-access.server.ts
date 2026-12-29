import "server-only";
import { planoEfetivoAssinatura } from "./billing-plans";
import { planAccess } from "./plan-benefits";
import type { createServiceClient } from "./supabase-server";

export async function featureAccess(db:ReturnType<typeof createServiceClient>, userId:string) {
  const {data,error}=await db.from("assinaturas").select("plano_codigo,status").eq("user_id",userId).maybeSingle();
  return error ? null : planAccess(planoEfetivoAssinatura(data).codigo);
}
