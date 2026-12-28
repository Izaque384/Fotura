import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

test.describe("landing: demonstração da arquitetura atual", () => {
  test("não apresenta a antiga navegação e mostra galerias no contexto do projeto", () => {
    const home = fs.readFileSync(path.join(process.cwd(), "app", "HomeClient.tsx"), "utf8");
    expect(home).toContain('["Painel","Projetos","Clientes","Vendas","Planos","Configurações","Ajuda e feedback"]');
    expect(home).not.toContain('["Painel","Galerias"');
    expect(home).toContain("+ Nova galeria");
    expect(home).not.toContain("<small>GALERIAS</small>");
    expect(home).toContain("lp2-real-projects");
    expect(home).toContain("lp2-real-project-folders");
    expect(home).toContain("lp2-real-selections");
    expect(home).not.toMatch(/Galerias e fotos|Seleção aberta|Seleção disponível|Seleção concluída|Em seleção/i);
    expect(home).toContain("Aguardando cliente");
    expect(home).toContain("ESPAÇO DE TRABALHO");
    expect(home).toContain("Acompanhe cada galeria até a publicação");
    expect(home).not.toContain('<span className="on">Galerias</span>');
    expect(home).not.toContain("lp2-real-public-hint");
  });

  test("o fluxo mostra projetos, pastas, seleção pública e seleções por pasta", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://images.unsplash.com/**", route => route.abort());
    await page.goto("/pt");
    const demo = page.locator(".lp2-demo");
    await expect(demo.getByText("Seus trabalhos em um só lugar")).toBeVisible();
    await expect(demo.locator(".lp2-demo-side")).not.toContainText("Galerias");
    await expect(demo.locator(".lp2-demo-side")).toContainText("Projetos");

    await demo.getByRole("button", { name: /Envie, organize e compartilhe/ }).click();
    await expect(demo.locator(".lp2-real-folders-head").getByText("Organize suas galerias")).toBeVisible();
    await expect(demo.locator(".lp2-real-workspace-tabs .on").getByText("Aguardando cliente")).toBeVisible();
    await expect(demo.locator(".lp2-real-workspace-overview-card.link")).toContainText("Link do projeto");
    await expect(demo.locator(".lp2-real-workspace-copy")).toContainText(/foturax\.com\.br\/p\/marina-pedro-[a-f0-9]{8}/);
    await expect(demo.locator(".lp2-real-workspace-metrics span")).toHaveText(["3 Galerias","150 Provas","13 Fotos selecionadas"]);
    await expect(demo.locator(".lp2-real-folder-info small")).toHaveText([/86 fotos/, /24 fotos/, /40 fotos/]);
    await expect(demo.getByText("Making of")).toBeVisible();

    await demo.getByRole("button", { name: /O cliente faz a seleção/ }).click();
    await expect(demo.getByText("Cerimônia", { exact: false }).first()).toBeVisible();
    await expect(demo.locator(".lp2-real-public-count")).toHaveText("24 fotos");
    await expect(demo.locator(".lp2-real-public-gallery-name span")).toHaveText("24 fotos na galeria");
    await expect(demo.locator(".lp2-real-public-grid .lp2-real-check.on")).toHaveCount(3);
    await expect(demo.locator(".lp2-real-public-hint")).toHaveCount(0);
    await expect(demo.locator(".lp2-real-selection-bar")).toContainText("3 selecionadas");

    await demo.getByRole("button", { name: /Siga até a entrega final/ }).click();
    await expect(demo.getByText("Acompanhe cada galeria até a publicação")).toBeVisible();
    await expect(demo.locator(".lp2-real-workspace-tabs .on").getByText("Entregue")).toBeVisible();
    await expect(demo.locator(".lp2-real-delivery-list")).toContainText("Preparando entrega");
    await expect(demo.locator(".lp2-real-delivery-row").filter({hasText:"Cerimônia"})).toContainText("3 fotos escolhidas · 1 comentário");
    await expect(demo.locator(".lp2-real-delivery-row").filter({hasText:"Recepção"})).toContainText("10 fotos finais publicadas");
  });
});

for (const [locale, watermark, originals, screens] of [
  ["pt", "Marca d’água", "Download dos originais", ["Abrir projeto", "150 Provas", "Finalizar seleção", "Ver entrega"]],
  ["en", "Optional watermark", "Download originals", ["Open project", "150 Proofs", "Finish selection", "View delivery"]],
  ["es", "Marca de agua", "Descarga de originales", ["Abrir proyecto", "150 Pruebas", "Finalizar selección", "Ver entrega"]],
] as const) {
  test(`landing /${locale}: demonstração e recursos por idioma`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://images.unsplash.com/**", route => route.abort());
    await page.goto("/" + locale);
    const prices = page.locator(".lp2-prices");
    await expect(prices.locator("li").filter({ hasText: "PIX" })).toHaveCount(locale === "pt" ? 3 : 0);
    const free = prices.locator("ul").first();
    await expect(free).toContainText(watermark);
    await expect(free).toContainText(originals);
    await expect(free).toContainText("ZIP");
    const frame = page.locator(".lp2-demo-frame");
    for (const [index, label] of screens.entries()) {
      await page.locator(".lp2-step").nth(index).click();
      await expect(frame).toContainText(label);
      if (locale !== "pt") {
        await expect(frame).not.toContainText(/Seus trabalhos|Aguardando cliente|Finalizar seleção|Fotos selecionadas|Voltar aos projetos|Acompanhe cada galeria|Abrir projeto|Adicionar fotos/);
      }
    }
  });
}
