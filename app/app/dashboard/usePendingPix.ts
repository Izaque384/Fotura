"use client";
import { formatPricingAmount } from "../../lib/pricing-markets";

import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase-client";

export const pendingSalesPath = "/dashboard/vendas?filtro=pendente";

export function usePendingPix() {
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  useEffect(() => {
    const db = createClient();
    let active = true, loading = false;
    async function load() {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const {data:{session}} = await db.auth.getSession();
        if (!session || !active) return;
        const {data,error} = await db.from("vendas_fotos")
          .select("galeria,valor_total_centavos")
          .eq("fotografo_id",session.user.id).eq("provedor","pix_direto").eq("status","pendente");
        if (active && !error) setAmounts(Object.fromEntries((data??[]).map(v=>[v.galeria,v.valor_total_centavos])));
      } finally { loading = false; }
    }
    const update = () => { void load().catch(()=>{}); };
    update();
    const timer = setInterval(update,30000);
    window.addEventListener("focus",update);
    document.addEventListener("visibilitychange",update);
    return () => {
      active=false;
      clearInterval(timer);
      window.removeEventListener("focus",update);
      document.removeEventListener("visibilitychange",update);
    };
  },[]);
  return (folders:{id:string}[]) => {
    const total=folders.reduce((sum,f)=>sum+(amounts[f.id]??0),0);
    return total ? "PIX aguardando conferência · "+formatPricingAmount(total,"BRL") : "";
  };
}
