import type {createServiceClient} from "./supabase-server";

export async function latestPix(db:ReturnType<typeof createServiceClient>,gallery:string) {
  const {data,error}=await db.from("vendas_fotos")
    .select("id,status,valor_total_centavos,qtd_extras,pix_codigo,expira_em")
    .eq("galeria",gallery).eq("provedor","pix_direto").order("criado_em",{ascending:false}).limit(1).maybeSingle();
  if(error)throw Error("Pedido indisponível");
  if(!data||data.status==="cancelado")return null;
  const status=data.status==="aguardando_pix"&&Date.parse(data.expira_em)<=Date.now()?"expirado":data.status;
  return {...data,status,pix_codigo:status==="aguardando_pix"?data.pix_codigo:null};
}
