import { expect, test } from "@playwright/test";
import fs from "node:fs";

test("novos logos, avatares e vídeos exigem R2 e não escrevem no Supabase Storage", () => {
  for (const [path, provider] of [
    ["app/perfil/page.tsx", 'destination.provider === "r2"'],
    ["app/dashboard/clientes/page.tsx", 'provider.provider === "r2"'],
    ["app/dashboard/ProjectCinematicSettings.tsx", 'dados.provider === "r2"'],
  ]) {
    const source = fs.readFileSync(path, "utf8");
    expect(source).toContain(provider);
    expect(source).toContain("Destino de armazenamento inválido");
    expect(source).not.toContain("storage.from(");
    expect(source).not.toContain("uploadToSignedUrl");
    expect(source).toContain('"If-None-Match": "*"');
  }
});
