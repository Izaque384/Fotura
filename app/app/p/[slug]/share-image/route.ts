import { NextRequest } from "next/server";
import sharp from "sharp";
import { socialCropRect } from "../../../../lib/project-social-crop";
import { createServiceClient } from "../../../../lib/supabase-server";
import { loadProjectSocialPreview } from "../../../../lib/project-social-preview.server";
import { downloadPrivateMediaBlob } from "../../../../lib/media-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unavailable() {
  return new Response(null, {
    status: 404,
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, noarchive" },
  });
}

/**
 * Stable Open Graph image endpoint, without expiring signed URLs in metadata.
 * Access is rechecked on each request, including after a password is enabled
 * or a project link expires. No raw image or storage path is exposed.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const preview = await loadProjectSocialPreview(slug);
  if (!preview?.capaPath) return unavailable();

  try {
    const data = await downloadPrivateMediaBlob(createServiceClient(), "fotos", preview.capaPath);
    if (!data || data.size > 15 * 1024 * 1024) return unavailable();
    const original = Buffer.from(await data.arrayBuffer());
    const oriented = await sharp(original, { limitInputPixels: 40_000_000 }).rotate().toBuffer({ resolveWithObject: true });
    const rect = socialCropRect(oriented.info.width, oriented.info.height, preview.crop);
    const compress = (quality: number) => sharp(oriented.data).extract(rect)
      .resize(1200, 630, { fit: "cover", position: "centre" })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();
    // WhatsApp requires a small OG image. Keep the JPEG under 600 KB.
    let image = await compress(72);
    if (image.length > 550_000) image = await compress(55);
    if (image.length > 550_000) image = await compress(38);
    if (image.length > 600_000) return unavailable();
    return new Response(new Uint8Array(image), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(image.length),
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, noarchive",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return unavailable();
  }
}
