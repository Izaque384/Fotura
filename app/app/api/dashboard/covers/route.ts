import { collectPages } from "../../../../lib/large-gallery";
import { resumoCatalogoAtivo } from "../../../../lib/gallery-media-catalog";
import { batchInFilter, mapMediaBatches } from "../../../../lib/batch-in-filter";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { signPrivateMediaUrls } from "../../../../lib/media-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (value: unknown, status = 200) => NextResponse.json(value, {
  status, headers: { "Cache-Control": "no-store, private" },
});

export async function GET(req: NextRequest) {
  const bearer = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer) return json({ error: "Não autorizado." }, 401);
  const db = createServiceClient();
  const { data: auth, error: authError } = await db.auth.getUser(bearer);
  if (authError || !auth.user) return json({ error: "Não autorizado." }, 401);
  const uid = auth.user.id;

  try {
    const galleries = await collectPages<{id:string;capa:string|null;etapa:string|null;prova:boolean|null;entrega_publicada_em:string|null}>((from,to)=>
      db.from("galerias").select("id,capa,etapa,prova,entrega_publicada_em").eq("user_id", uid).order("id").range(from,to),
      row=>row.id);
    if (!galleries.length) return json({ covers: {} });
    const covers: Record<string, { name: string; url: string; fallback?: string; count: number }> = {};
    const summaries = await mapMediaBatches(galleries, async gallery => {
      try {
        return await resumoCatalogoAtivo(db, uid, gallery);
      } catch {
        // Nunca substituir uma contagem indisponível por zero ou pelas provas.
        return null;
      }
    });
    const candidates = summaries.flatMap((summary, index) => {
      if (!summary) return [];
      const galleryId = galleries[index].id;
      covers[galleryId] = { count: summary.qtd, name: summary.cover?.name ?? "", url: "" };
      return summary.cover ? [{ galleryId, ...summary.cover }] : [];
    });
    const registeredPaths=new Set<string>();
    for(const keys of batchInFilter(candidates.map(c=>c.thumb))){
      const {data,error}=await db.from("fotura_media_objects").select("object_key")
        .eq("bucket","fotos").eq("owner_id", uid).in("object_key",keys);
      if(error)throw error;
      for(const row of data??[])registeredPaths.add(row.object_key);
    }
    const lookup: Record<string, string> = {};
    // Both original and thumbnail are owned by the same studio. If the thumb
    // is missing, the original is a safe fallback instead of a broken image.
    for (let i = 0; i < candidates.length; i += 75) {
      const chunk = candidates.slice(i, i + 75);
      const paths = chunk.flatMap(x => registeredPaths.has(x.thumb) ? [x.thumb, x.original] : [x.original]);
      Object.assign(lookup, await signPrivateMediaUrls(db, "fotos", paths, 3600).catch(() => ({})));
    }
    for (const item of candidates) {
      const url = lookup[item.thumb] ?? lookup[item.original];
      if (url) covers[item.galleryId].url = url;
      if (lookup[item.original] && lookup[item.original] !== url) {
        covers[item.galleryId].fallback = lookup[item.original];
      }
    }
    return json({ covers, incomplete: summaries.includes(null) });
  } catch {
    return json({ error: "Falha ao consultar galerias." }, 503);
  }
}
