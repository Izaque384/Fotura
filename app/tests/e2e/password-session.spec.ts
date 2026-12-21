import { test, expect } from "@playwright/test";
import { NextRequest } from "next/server";
import { criarTokenGaleria, nomeCookieGaleria, temAcessoGaleria } from "../../lib/gallery-access";
import { criarTokenProjeto, nomeCookieProjeto, temAcessoProjeto } from "../../lib/project-access";
import { gallerySession } from "../../lib/access-version.server";

test("troca e reativação invalidam os dois cookies, inclusive nas rotas de mídia", async () => {
  const previous = process.env.GALLERY_SESSION_SECRET;
  process.env.GALLERY_SESSION_SECRET = "test-only";
  try {
    const version = "project:2026-12-21T12:00:00Z";
    const cookie = [
      nomeCookieProjeto("project") + "=" + criarTokenProjeto("project", version).valor,
      nomeCookieGaleria("gallery") + "=" + criarTokenGaleria("gallery", version).valor,
    ].join("; ");
    const request = new NextRequest("https://example.test", { headers: { cookie } });
    expect(temAcessoProjeto(request, "project", version)).toBe(true);
    expect(temAcessoGaleria(request, "gallery", version)).toBe(true);
    for (const stamp of [null, "2026-12-21T12:00:01Z", "2026-12-21T12:00:02Z"]) {
      const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { atualizado_em: stamp } }) };
      const db = { from: () => query } as unknown as Parameters<typeof gallerySession>[1];
      expect(await gallerySession(request, db, "gallery", "project")).toBe(false);
      expect(temAcessoProjeto(request, "project", "project:" + stamp)).toBe(false);
    }
  } finally {
    if (previous === undefined) delete process.env.GALLERY_SESSION_SECRET;
    else process.env.GALLERY_SESSION_SECRET = previous;
  }
});
