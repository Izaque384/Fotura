export type SocialCrop = {
  foto: { pastaId: string; arquivo: string } | null;
  x: number;
  y: number;
  zoom: number;
};
export const SOCIAL_WIDTH = 1200;
export const SOCIAL_HEIGHT = 630;
export const DEFAULT_SOCIAL_CROP: SocialCrop = { foto: null, x: 50, y: 50, zoom: 1 };

export function validateSocialCrop(input: unknown): SocialCrop | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const v = input as Record<string, unknown>;
  if (typeof v.x !== "number" || !Number.isFinite(v.x) || v.x < 0 || v.x > 100 ||
      typeof v.y !== "number" || !Number.isFinite(v.y) || v.y < 0 || v.y > 100 ||
      typeof v.zoom !== "number" || !Number.isFinite(v.zoom) || v.zoom < 1 || v.zoom > 3) return null;
  let foto: SocialCrop["foto"] = null;
  if (v.foto !== null) {
    if (!v.foto || typeof v.foto !== "object" || Array.isArray(v.foto)) return null;
    const f = v.foto as Record<string, unknown>;
    if (typeof f.pastaId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(f.pastaId) ||
        typeof f.arquivo !== "string" || !f.arquivo || f.arquivo.length > 255 ||
        /[\\/\x00-\x1f\x7f]/.test(f.arquivo) || f.arquivo === "." || f.arquivo.includes("..")) return null;
    foto = { pastaId: f.pastaId, arquivo: f.arquivo };
  }
  return { foto, x: v.x, y: v.y, zoom: v.zoom };
}

/** Stored separately from cinematic intro values inside the existing project JSON. */
export function readSocialCrop(config: unknown): SocialCrop {
  if (!config || typeof config !== "object") return { ...DEFAULT_SOCIAL_CROP };
  return validateSocialCrop((config as Record<string, unknown>).socialPreview) ?? { ...DEFAULT_SOCIAL_CROP };
}

/** The same source rectangle is used for the editor and Sharp output. */
export function socialCropRect(width: number, height: number, crop: SocialCrop) {
  const ratio = SOCIAL_WIDTH / SOCIAL_HEIGHT;
  const w = Math.max(1, Math.min(width, Math.round(Math.min(width, height * ratio) / crop.zoom)));
  const h = Math.max(1, Math.min(height, Math.round(Math.min(height, width / ratio) / crop.zoom)));
  return { width: w, height: h, left: Math.round((width - w) * crop.x / 100), top: Math.round((height - h) * crop.y / 100) };
}
