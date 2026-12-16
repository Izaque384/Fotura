import { NextRequest } from "next/server";
import sharp from "sharp";
import { published } from "../../../../../lib/portfolio.server";
import { validSlug } from "../../../../../lib/portfolio";
import { loadProjectSocialPreview } from "../../../../../lib/project-social-preview.server";
import { downloadPrivateMediaBlob } from "../../../../../lib/media-storage";
import { createServiceClient } from "../../../../../lib/supabase-server";
import { socialCropRect } from "../../../../../lib/project-social-crop";
import { consumirRateLimit } from "../../../../../lib/rate-limit";
export const dynamic = "force-dynamic";
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string; key: string }> },
) {
  const { slug, key } = await params;
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
    "X-Content-Type-Options": "nosniff",
  };
  const missing = () => new Response(null, { status: 404, headers });
  try {
    if (!validSlug(slug) || !/^[a-f0-9]{32}$/.test(key)) return missing();
    if (!(await consumirRateLimit(req, "portfolio_image", slug, 60, 150)))
      return new Response(null, { status: 429, headers });
    const page = await published(slug);
    const work = page?.list.find((f) => f.key === key);
    if (!work || !page) return missing();
    const photo = await loadProjectSocialPreview(work.id);
    if (
      !photo?.capaPath ||
      photo.protegido ||
      photo.expirado ||
      photo.userId !== page.owner ||
      photo.shareVersion !== work.revision
    )
      return missing();
    const file = await downloadPrivateMediaBlob(
      createServiceClient(),
      "fotos",
      photo.capaPath,
    );
    if (!file || file.size > 15 * 1024 * 1024) return missing();
    const oriented = await sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 40000000,
    })
      .rotate()
      .toBuffer({ resolveWithObject: true });
    const bytes = await sharp(oriented.data)
      .extract(
        socialCropRect(oriented.info.width, oriented.info.height, photo.crop),
      )
      .resize(1200, 630)
      .jpeg({ quality: 82 })
      .toBuffer();
    return new Response(new Uint8Array(bytes), {
      headers: { ...headers, "Content-Type": "image/jpeg" },
    });
  } catch {
    return missing();
  }
}
