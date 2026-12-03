import { test, expect } from "@playwright/test";
import { decidirAssinatura, precisaReconciliar, type AssinaturaPersistida, type SubscriptionSnapshot } from "../../lib/billing-reconciliation-policy";

const a: AssinaturaPersistida = { plano_codigo:"gratis",status:"active",provedor:"stripe",provedor_cliente_id:"cus_test",provedor_assinatura_id:null,periodo_inicio:null,periodo_fim:null,cancelar_no_fim:false,atualizado_em:"2026-12-02T23:00:00Z" };
const s: SubscriptionSnapshot = { id:"sub_test",customer:"cus_test",status:"active",cancel_at_period_end:false,metadata:{fotura_user_id:"user"},items:{data:[{price:{id:"price_profissional"},current_period_start:1796254959,current_period_end:1798933359}]} };
const map = (price: string|null) => price === "price_profissional" ? "profissional" as const : null;
test("recupera pagamento confirmado mesmo sem webhook",()=>{
  expect(precisaReconciliar(a)).toBe(true);
  expect(decidirAssinatura(a,"user",[s],map)).toMatchObject({plano_codigo:"profissional",status:"active",provedor_assinatura_id:"sub_test",periodo_fim:"2027-01-02T23:42:39.000Z"});
});
test("não libera compra incompleta, sem pagamento ou sem preço conhecido",()=>{
  expect(decidirAssinatura(a,"user",[{...s,status:"incomplete"}],map)).toBeNull();
  expect(decidirAssinatura(a,"user",[{...s,status:"past_due"}],map)).toBeNull();
  expect(()=>decidirAssinatura(a,"user",[s],()=>null)).toThrow();
  expect(decidirAssinatura(a,"user",[],map)).toBeNull();
});
test("não aceita outro cliente, usuário ou assinaturas duplicadas",()=>{
  expect(()=>decidirAssinatura(a,"user",[{...s,customer:"cus_other"}],map)).toThrow();
  expect(()=>decidirAssinatura(a,"user",[{...s,metadata:{fotura_user_id:"other"}}],map)).toThrow();
  expect(()=>decidirAssinatura(a,"user",[s,{...s,id:"sub_other"}],map)).toThrow();
});
test("evento atrasado não revoga nova assinatura, cancelamento confirmado retorna ao grátis",()=>{
  const pago={...a,plano_codigo:"profissional",provedor_assinatura_id:"sub_test"};
  const cancelado={...s,status:"canceled"};
  expect(decidirAssinatura(pago,"user",[cancelado],map)).toMatchObject({plano_codigo:"gratis",provedor_assinatura_id:null});
  expect(decidirAssinatura(pago,"user",[cancelado,{...s,id:"sub_new"}],map)).toMatchObject({plano_codigo:"profissional",provedor_assinatura_id:"sub_new"});
  expect(decidirAssinatura({...a,plano_codigo:"legacy"},"user",[],map)).toBeNull();
});
