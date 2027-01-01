import { variantePublicaDaGaleria, type VariantePublica } from "./public-gallery-media-variant";
import type { createServiceClient } from "./supabase-server";
import { batchInFilter, mapMediaBatches } from "./batch-in-filter";

type DB = ReturnType<typeof createServiceClient>;
type Scope = {owner:string; project:string; gallery:string; names:string[]; delivery?:{variant:VariantePublica; publishedAt:string|null}};

export function validPhotoBatch(value:unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 10 &&
    new Set(value).size === value.length && value.every(name =>
      typeof name === "string" && name.length > 0 && name.length <= 300 &&
      ![".", "..", "thumbs", "entrega"].includes(name) && !/[\\/"\u0000-\u001f\u007f]/.test(name));
}

export async function deleteProofs(db:DB, {owner,project,gallery,names,delivery}:Scope, removeR2:(key:string)=>Promise<void>) {
  const variant=delivery?.variant??"principal";
  const prefix = owner+"/"+gallery+"/"+(variant==="entrega"?"entrega/":"");
  const paths = (name:string) => [prefix+"thumbs/"+name, prefix+name];
  const removed:string[] = [];
  function fail(status:number,error:string){return {status,body:{error,excluidas:removed}}}
  if(!validPhotoBatch(names) || (delivery && names.length!==1))
    return fail(400,"Confirme uma foto por vez na entrega.");
  try {
    const registry = await mapMediaBatches(batchInFilter(names.flatMap(paths)),async keys=>{
      const result = await db.from("fotura_media_objects").select("object_key")
        .eq("bucket","fotos").eq("owner_id",owner).in("object_key",keys);
      if(result.error || !result.data) throw Error();
      return result.data.map(row=>String(row.object_key));
    });
    const r2 = new Set(registry.flat());
    // A migrated original may still have a copy in the legacy catalog.
    const legacy = new Set<string>();
    for(const batch of batchInFilter(names)){
      const result = await db.rpc("listar_fotos_galeria_storage",{
        p_user:owner,p_galeria:gallery,p_variante:variant
      }).in("nome",batch);
      if(result.error || !result.data) throw Error();
      for(const row of result.data) legacy.add(row.nome);
    }
    if(names.some(n=>!legacy.has(n)&&!r2.has(prefix+n)))
      return fail(409,"A lista de fotos mudou. Confira a galeria e tente novamente.");

    // Revalidate for each group, including after a slow storage operation.
    for(let i=0;i<names.length;i+=3){
      const [source,...history] = await Promise.all([
        db.from("galerias").select("id,etapa,prova,entrega_publicada_em").eq("id",gallery)
          .eq("user_id",owner).eq("projeto_id",project).maybeSingle(),
        ...(delivery ? [] : [
        db.from("selecoes").select("galeria").eq("galeria",gallery).limit(1),
        db.from("selecao_listas").select("galeria").eq("galeria",gallery).limit(1),
        db.from("vendas_fotos").select("id").eq("galeria",gallery).limit(1),
        db.from("galeria_foto_metadata").select("nome").eq("galeria_id",gallery).eq("variante","entrega").limit(1),
        ]),
      ] as const);
      if(source.error || history.some(r=>r.error || !r.data)) throw Error();
      if(!source.data) return fail(404,"Galeria não encontrada neste projeto.");
      if(delivery){
        const current=source.data;
        if(current.etapa!=="entrega" || current.entrega_publicada_em!==delivery.publishedAt ||
           await variantePublicaDaGaleria(db,current)!==variant)
          return fail(409,"A entrega mudou. Atualize a galeria antes de excluir.");
        // Without final metadata, legacy galleries must still resolve to finals, never proofs.
        if(variant==="entrega" && !current.prova){
          const remaining=await db.from("galeria_foto_metadata").select("nome")
            .eq("galeria_id",gallery).eq("variante","entrega").neq("nome",names[0]).limit(1);
          if(remaining.error) throw Error();
          if(!remaining.data?.length){
            const selection=await db.from("selecoes").select("finalizada").eq("galeria",gallery).maybeSingle();
            if(selection.error) throw Error();
            if(!selection.data?.finalizada)
              return fail(409,"Não foi possível garantir que as provas continuem privadas.");
          }
        }
      } else if(source.data.etapa!=="prova" || source.data.entrega_publicada_em || history.some(r=>r.data?.length))
        return fail(409,"Não é possível excluir fotos de uma galeria com seleção, venda ou entrega iniciada.");
      // Finish each small group before reporting progress. Never delete by prefix.
      const results=await Promise.allSettled(names.slice(i,i+3).map(async name=>{
        const keys=paths(name);
        for(const key of keys) if(r2.has(key)) await removeR2(key);
        if(legacy.has(name)){
          const result=await db.storage.from("fotos").remove(keys);
          if(result.error) throw Error();
        }
        const updates=await Promise.all([
          db.from("galerias").update({capa:null}).eq("id",gallery).eq("user_id",owner)
            .eq("projeto_id",project).eq("capa",name),
          db.from("galeria_projetos").update({capa_galeria_id:null,capa_arquivo:null})
            .eq("id",project).eq("user_id",owner).eq("capa_galeria_id",gallery).eq("capa_arquivo",name),
          db.from("galeria_foto_metadata").delete().eq("galeria_id",gallery)
            .eq("user_id",owner).eq("variante",variant).eq("nome",name),
        ]);
        if(updates.some(r=>r.error)) throw Error();
        if(keys.some(k=>r2.has(k))){
          const result=await db.from("fotura_media_objects").delete().eq("bucket","fotos")
            .eq("owner_id",owner).in("object_key",keys.filter(k=>r2.has(k)));
          if(result.error) throw Error();
        }
        removed.push(name);
      }));
      if(results.some(r=>r.status==="rejected")) throw Error();
    }
    return {status:200,body:{excluidas:removed}};
  } catch {
    return fail(503,"Não foi possível concluir a exclusão. Confira as fotos restantes e tente novamente.");
  }
}
