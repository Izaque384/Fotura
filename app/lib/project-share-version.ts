import { createHash, randomUUID } from "node:crypto";
import { readSocialCrop, type SocialCrop } from "./project-social-crop";

type ProjectShareSource = { abertura_config?: unknown; capa_galeria_id?: unknown; capa_arquivo?: unknown };
export function readShareRevision(config: unknown): string | null {
  if (!config || typeof config !== "object") return null;
  const value = (config as Record<string, unknown>).socialPreviewRevision;
  return typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value) ? value : null;
}
export function nextShareRevision(config: unknown, crop: SocialCrop): string | null {
  return JSON.stringify(readSocialCrop(config)) === JSON.stringify(crop)
    ? readShareRevision(config)
    : randomUUID();
}
// Stable for repeated sharing, but a new saved edit (even reverting a crop)
// receives its own identity. Legacy projects need no migration.
export function projectShareVersion(p: ProjectShareSource): string {
  const crop=readSocialCrop(p.abertura_config);
  const cover=crop.foto ?? {pastaId:p.capa_galeria_id??null,arquivo:p.capa_arquivo??null};
  return createHash("sha256").update(JSON.stringify([readShareRevision(p.abertura_config),crop,cover])).digest("hex").slice(0,16);
}
