import { test, expect } from "@playwright/test";
import { appearance, defaults } from "../../lib/gallery-appearance";
import { studioData, validation } from "../../lib/portfolio";
test("configurações fora do intervalo não alteram os padrões", () => {
  expect(
    appearance({
      mobile: 0,
      gap: 50,
      columns: 10,
      height: -2,
      font: "other",
      align: null,
    }),
  ).toEqual(defaults);
  expect(appearance({ columns: 5, gap: 0, align: "right" })).toMatchObject({
    columns: 5,
    gap: 0,
    align: "right",
  });
  expect(
    validation(studioData({ name: "Foto", slug: "foto", works: [] })),
  ).toBeTruthy();
  expect(
    validation(
      studioData({ name: "Foto", slug: "foto", works: ["a".repeat(32)] }),
    ),
  ).toBe("");
});
for (const width of [390, 1440])
  test(
    "comparação sem histórico de visualização na galeria de cliente " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      const id = "304c3059-9afd-492f-ac93-8d286840f16e";
      const src =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='600'%3E%3C/svg%3E";
      const writes: string[][] = [];
      await page.route("**/api/galeria/resolve**", (r) =>
        r.fulfill({ json: { id, ref: id } }),
      );
      await page.route("**/api/galeria/publica**", (r) =>
        r.fulfill({
          json: {
            galeria: {
              titulo: "Casamento",
              prova: true,
              desbloqueada: true,
              etapa: "selecao",
              limite: 1,
            },
            perfil: { nome: "Estúdio" },
          },
        }),
      );
      await page.route("**/api/fotos/signed**", (r) =>
        r.fulfill({
          json: {
            fotos: Array.from({ length: 60 }, (_, i) => ({
              nome: i + ".jpg",
              url: src,
              thumb: src,
              largura: 800,
              altura: 600,
            })),
          },
        }),
      );
      await page.route("**/api/fotos/preview**", (r) =>
        r.fulfill({
          contentType: "image/svg+xml",
          body: decodeURIComponent(src.split(",")[1]),
        }),
      );
      await page.route("**/api/galeria/selecao", (r) => {
        writes.push(r.request().postDataJSON().fotos);
        return r.fulfill({ json: { ok: true } });
      });
      await page.goto("/g/" + id, { waitUntil: "domcontentloaded" });
      const click = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      await click("Ampliar foto 01");
      await page
        .locator(".gc-lightbox")
        .getByRole("button", { name: "Comparar fotos" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Comparar fotografias" });
      await expect(dialog).toBeVisible();
      await click("Zoom 2x");
      for (const img of await dialog.locator("img").all())
        await expect(img).toHaveCSS("transform", /matrix\(2/);
      await click("Próxima na posição 2");
      await click("Escolher foto 03");
      await click("Escolher foto 01");
      await expect(dialog.getByRole("status")).toContainText("máximo");
      await expect.poll(() => writes).toEqual([["2.jpg"]]);
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await click("Ver foto 10");
      await expect(
        page.getByRole("dialog", { name: "Foto 10 de 60" }),
      ).toBeVisible();
      expect(
        await page.evaluate(() =>
          Object.keys(localStorage).some((key) =>
            key.startsWith("ft-position-v1:"),
          ),
        ),
      ).toBe(false);
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("button", { name: "Ampliar foto 01" }),
      ).toBeVisible();
      await expect(page.getByText(/Continuar da foto/)).toHaveCount(0);
      await expect(page.locator(".gc-lightbox")).toHaveCount(0);
    },
  );
