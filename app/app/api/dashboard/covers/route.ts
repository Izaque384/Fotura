import { collectPages } from "../../../../lib/large-gallery";
import { batchInFilter } from "../../../../lib/batch-in-filter";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { signPrivateMediaUrls } from "../../../../lib/media-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (value: unknown, status = 200) => NextResponse.json(value, {
  status, headers: { "Cache-Control": "no-store, private" },
});

/**
 * Dashboard thumbnails no longer depend on the Supabase Storage inventory.
 * All covers are scoped to the authenticated studio and resolved from verified
 * R2 records. The bucket remains private; signed URLs expire after one hour.
 */
export async function GET(req: NextRequest) {
  const bearer = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer) return json({ error: "Não autorizado." }, 401);
  const db = createServiceClient();
  const { data: auth, error: authError } = await db.auth.getUser(bearer);
  if (authError || !auth.user) return json({ error: "Não autorizado." }, 401);
  const uid = auth.user.id;

  try {
    const galleries = await collectPages<{id:string;capa:string|null}>((from,to)=>
      db.from("galerias").select("id,capa").eq("user_id", uid).order("id").range(from,to),
      row=>row.id);
    if (!galleries.length) return json({ covers: {} });
    const preferred = new Map(galleries.map(g=>[g.id,g.capa]));
    // Keep a count and one cover per gallery rather than every studio object.
    const byGallery = new Map<string,{name:string; created:string; count:number}>();
    let after = "";
    for (;;) {
      const query = db.from("fotura_media_objects")
        .select("object_key,created_at").eq("bucket", "fotos").eq("owner_id", uid)
        .not("object_key","like",uid+"/%/%/%").order("object_key").limit(500);
      const {data,error} = await (after ? query.gt("object_key",after) : query);
      if (error || !data) throw error ?? Error("Catálogo ausente");
      if (!data.length) break;
      const cursor=String(data[data.length-1].object_key);
      if(cursor===after) throw Error("Página repetida");
      after=cursor;
      for(const item of data){
        const segments=String(item.object_key).split("/");
        const [owner,id,name]=segments;
        if(segments.length!==3 || owner!==uid || !preferred.has(id) || name==="entrega" || name==="thumbs")continue;
        const created=String(item.created_at??"");
        const prior=byGallery.get(id);
        if(!prior){byGallery.set(id,{name,created,count:1});continue}
        prior.count++;
        const cover=preferred.get(id);
        if(name===cover || (prior.name!==cover && (created<prior.created ||
            (created===prior.created && name.localeCompare(prior.name)<0)))){
          prior.name=name;
          prior.created=created;
        }
      }
    }

    const covers: Record<string, { name: string; url: string; count: number }> = {};
    const candidates: Array<{ galleryId: string; name: string; thumb: string; original: string }> = [];
    for (const gallery of galleries) {
      const galleryId = String(gallery.id);
      const selected = byGallery.get(galleryId);
      if (!selected) continue;
      const original = uid + "/" + galleryId + "/" + selected.name;
      candidates.push({ galleryId, name: selected.name, thumb: uid + "/" + galleryId + "/thumbs/" + selected.name, original });
    }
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
      Object.assign(lookup, await signPrivateMediaUrls(db, "fotos", paths, 3600));
    }
    for (const item of candidates) {
      const url = lookup[item.thumb] ?? lookup[item.original];
      if (url) covers[item.galleryId] = {
        name: item.name, url, count: byGallery.get(item.galleryId)!.count,
      };
    }
    return json({ covers });
  } catch {
    return json({ error: "Falha ao assinar capas no R2." }, 503);
  }
}
