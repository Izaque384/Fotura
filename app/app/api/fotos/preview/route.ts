import { studioLogoPath } from "../../../../lib/gallery-watermark-render.server";
import { galleryWatermark } from "../../../../lib/gallery-watermark-policy.server";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { createServiceClient } from "../../../../lib/supabase-server";
import { gallerySession } from "../../../../lib/access-version.server";
import { dataCalendarioExpirada } from "../../../../lib/date-only";
import { uuidValido } from "../../../../lib/validation";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { variantePublicaDaGaleria } from "../../../../lib/public-gallery-media-variant";
import { verifiedR2Keys } from "../../../../lib/media-storage";

import { compositeWatermark } from "../../../../lib/gallery-watermark-composite";
import {
  ensurePreview,
  previewKey,
  privateCache,
  readVersion,
  versionOf,
} from "../../../../lib/preview-cache.server";
import { r2PhysicalKey, signPrivateR2ReadUrl } from "../../../../lib/r2-storage";

export const maxDuration = 60;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": privateCache,
  "X-Robots-Tag": "noindex, noarchive",
  "Referrer-Policy": "no-referrer",
};
function erro(status: number) {
  return Response.json({ error: "Prévia indisponível. Tente novamente." }, { status, headers });
}

type DB = ReturnType<typeof createServiceClient>;
async function source(db: DB, bucket: "fotos" | "marca", path: string) {
  const cap = (bucket === "marca" ? 5 : 50) * 1024 * 1024;
  if ((await verifiedR2Keys(db, bucket, [path])).has(path)) {
    const version = await versionOf(r2PhysicalKey(bucket, path), cap);
    return version && { version, read: () => readVersion(version) };
  }
  // Legacy media only. Never fall through on an error reading a registered R2 object.
  const storage = db.storage.from(bucket);
  const { data, error } = await storage.info(path);
  if (error || !data) {
    if (String(error?.statusCode) === "404" || String(error?.status) === "404") return null;
    throw new Error("Falha ao verificar a mídia");
  }
  if (!data.version) throw new Error("Mídia sem versão");
  const version = { bucket, path, id: data.id, version: data.version };
  return {
    version,
    read: async () => {
      const { data: blob, error } = await storage.download(path);
      if (error || !blob || blob.size < 1 || blob.size > cap) throw new Error("Mídia inválida");
      const current = await storage.info(path);
      if (current.error || current.data?.version !== version.version) throw new Error("Mídia alterada");
      return Buffer.from(await blob.arrayBuffer());
    },
  };
}

function lifetime(date: string | null) {
  if (!date) return 60;
  // link_ate is inclusive in America/Sao_Paulo. Leave a second for signing.
  const end = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? Date.parse(date + "T00:00:00-03:00") + 86400000
    : Date.parse(date);
  return Number.isFinite(end) ? Math.min(60, Math.floor((end - Date.now()) / 1000) - 1) : 0;
}

/** Renderiza uma prévia de maior qualidade, inclusive para fotos antigas.
 * Nunca entrega diretamente os bytes originais e aplica as regras de acesso. */
export async function GET(req: NextRequest) {
  const galeriaId = req.nextUrl.searchParams.get("galeria")?.trim() ?? "";
  const arquivo = req.nextUrl.searchParams.get("arquivo")?.trim() ?? "";
  const modo = req.nextUrl.searchParams.get("modo");
  if (
    !uuidValido(galeriaId) ||
    !arquivo ||
    arquivo.length > 300 ||
    /[\\/\u0000-\u001f\u007f]/.test(arquivo) ||
    arquivo === "." ||
    arquivo === ".." ||
    (modo !== "grade" && modo !== "lightbox")
  )
    return erro(400);
  try {
    if (!(await consumirRateLimit(req, "gallery_preview_image", galeriaId, 60, modo === "grade" ? 600 : 180)))
      return erro(429);

    const db = createServiceClient();
    async function authorize() {
      const { data: galeria, error: erroGaleria } = await db
        .from("galerias")
        .select(
          "id,user_id,visivel,link_ate,tem_senha,etapa,prova,entrega_publicada_em,projeto_id,watermark_ativo,watermark_texto,watermark_opacidade",
        )
        .eq("id", galeriaId)
        .maybeSingle();
      if (erroGaleria) return erro(503);
      if (!galeria || galeria.visivel === false) return erro(404);
      if (dataCalendarioExpirada(galeria.link_ate as string | null)) return erro(403);
      if (galeria.tem_senha && !(await gallerySession(req, db, galeriaId, galeria.projeto_id)))
        return erro(401);
      const [variante, protection] = await Promise.all([
        variantePublicaDaGaleria(db, galeria),
        galleryWatermark(db, galeria),
      ]);
      const owner = String(galeria.user_id);
      const base = owner + "/" + galeriaId + (variante === "entrega" ? "/entrega" : "");
      const grade = modo === "grade";
      const [original, thumb] = await Promise.all([
        source(db, "fotos", base + "/" + arquivo),
        grade ? source(db, "fotos", base + "/thumbs/" + arquivo) : null,
      ]);
      if (!original) return erro(404);
      const input = thumb ?? original;
      const limit = protection.active ? (grade ? 1080 : 2100) : grade ? 960 : 2560;
      const mime = grade && !protection.active ? "image/webp" : "image/jpeg";
      let studio = "",
        logo: Awaited<ReturnType<typeof source>> = null;
      if (protection.active) {
        const { data, error } = await db
          .from("perfis")
          .select("nome_estudio,logo_url")
          .eq("id", owner)
          .maybeSingle();
        if (error) throw error;
        studio = String(data?.nome_estudio || "FOTURA");
        const path = protection.style.tipo === "logo" ? studioLogoPath(owner, data?.logo_url) : null;
        if (path) {
          logo = await source(db, "marca", path);
          if (!logo) throw new Error("Logo indisponível");
        }
      }
      const key = previewKey({
        owner,
        galeriaId,
        arquivo,
        variante,
        etapa: galeria.etapa,
        prova: galeria.prova,
        original: original.version,
        thumb: thumb?.version,
        modo,
        limit,
        mime,
        encoding: protection.active ? "mozjpeg90" : grade ? "webp88-effort2" : "jpeg95-444",
        protection,
        studio,
        logo: logo?.version,
        renderer: 1,
      });
      async function generate() {
        const bytes = await input.read();
        if (protection.active)
          return compositeWatermark(
            bytes,
            protection.style,
            protection.opacity,
            limit,
            studio,
            logo ? await logo.read() : null,
          );
        const pipeline = sharp(bytes, { limitInputPixels: 65_000_000 }).rotate().resize({
          width: limit,
          height: limit,
          fit: "inside",
          withoutEnlargement: true,
          kernel: sharp.kernel.lanczos3,
          fastShrinkOnLoad: grade,
        });
        return (
          grade
            ? pipeline.webp({ quality: 88, effort: 2 })
            : pipeline.jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
        ).toBuffer();
      }
      return { key, mime, generate, date: galeria.link_ate };
    }
    const started = Date.now();
    const first = await authorize();
    if (first instanceof Response) return first;
    const state = await ensurePreview(first.key, first.mime, first.generate);
    const current = state === "hit" && Date.now() - started < 1000 ? first : await authorize();
    if (current instanceof Response) return current;
    if (current.key !== first.key) return erro(409);
    const ttl = lifetime(current.date);
    if (ttl < 1) return erro(403);
    return new Response(null, {
      status: 307,
      headers: { ...headers, Location: signPrivateR2ReadUrl(current.key, ttl), "X-Preview-Cache": state },
    });
  } catch {
    return erro(503);
  }
}
