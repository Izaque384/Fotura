import { expect, test, type Page } from "@playwright/test";

const projectId = "1e86ef4c-501b-46e8-8ea9-8032554e9d9c";
const folderId = "304c3059-9afd-492f-ac93-8d286840f16e";
const secondFolder = "304c3059-9afd-492f-ac93-8d286840f16f";
const cover = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1200' height='800'%3E%3Crect width='1200' height='800' fill='%2380526b'/%3E%3C/svg%3E";
const perfil = { nome: "Estúdio", logo: null, cor: "#111222" };
const project = {
  projeto: { id: projectId, evento:{tipo:"Casamento",data:"2026-09-12"}, heroEstilo:"premium", nome: "Projeto tela inteira", descricao: "Memórias", publicRef: "projeto-tela-inteira", modelo: "casamento", capaUrl: cover, temSenha: false, desbloqueado: true, linkExpirado: false },
  perfil,
  pastas: [
    { id: folderId, titulo: "Cerimônia", ordem: 0, etapa: "entrega", thumbnailUrl: cover },
    { id: secondFolder, titulo: "Festa", ordem: 1, etapa: "entrega", thumbnailUrl: cover },
  ],
};
async function mock(page: Page) {
  await page.route("**/api/projeto/publico?**", route => route.fulfill({ json: project }));
  await page.route("**/api/galeria/publica**", route => route.fulfill({ json: {
    galeria: { titulo: "Cerimônia", capa: null, prova: false, etapa: "entrega", limite: 0, prazo: null, linkAte: null, temSenha: false, desbloqueada: true, linkExpirado: false, downloadAtivo: false, downloadIndividual: false, downloadCompleto: false, watermarkAtivo: false, watermarkTexto: null, watermarkOpacidade: 22, assistenteAtivo: false },
    perfil, selecao: null, listas: [],
  } }));
  await page.route("**/api/fotos/signed**", route => route.fulfill({ json: { fotos: [{ nome: "foto.jpg", url: cover, thumb: cover, largura: 1200, altura: 800 }], capaUrl: cover } }));
  await page.route("**/api/analytics/event", route => route.fulfill({ json: {} }));
}
async function assertCover(page: Page, heroSelector: string, belowSelector: string, hint: string) {
  const hero = page.locator(heroSelector);
  const next = page.locator(belowSelector);
  await expect(hero.getByText(hint)).toBeVisible();
  const studio = hero.locator(".ft-cover-name");
  const title = hero.getByRole("heading", { level: 1 });
  await expect(studio).toHaveText("Estúdio");
  await expect(studio).toHaveCSS("font-weight", "600");
  await expect(studio).toHaveCSS("text-transform", "uppercase");
  await expect(studio).toHaveCSS("font-size", page.viewportSize()!.width <= 600 ? "10px" : "12px");
  await expect(title).toHaveCSS("font-weight", "400");
  await expect(title).toHaveCSS("font-family", /Bodoni|publicCoverFont/i);
  await expect(studio).toHaveCSS("font-family", /Sora/i);
  const coverBounds = (await hero.boundingBox())!;
  const studioBounds = (await studio.boundingBox())!;
  const titleBounds = (await title.boundingBox())!;
  expect(studioBounds.y - coverBounds.y).toBeLessThan(coverBounds.height * .2);
  expect(studioBounds.y + studioBounds.height).toBeLessThan(titleBounds.y);
  expect(Math.abs(studioBounds.x - titleBounds.x)).toBeLessThanOrEqual(2);
  await expect(next).toBeAttached();
  await expect.poll(async () => hero.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return Math.abs(rect.height - window.innerHeight * (window.innerWidth <= 600 ? .72 : .68));
  })).toBeLessThanOrEqual(1);
  await expect.poll(async () => next.evaluate(el => el.getBoundingClientRect().top)).toBeCloseTo(coverBounds.y+coverBounds.height,0);
  await expect(hero.getByText(hint)).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  await hero.getByRole("button",{name:hint}).click();
  await expect(next).toBeInViewport();
}
for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`capa editorial e rolagem nas telas públicas - ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mock(page);
    await page.goto("/p/projeto-tela-inteira");
    await assertCover(page, ".ft-cover", ".pc-home-main", "Ver galerias");
    await expect(page.locator(".ft-cover-event")).toHaveText("Casamento / 12 de setembro de 2026");
    await page.getByRole("button", { name: "Abrir galeria Cerimônia" }).click();
    await expect(page.locator(".gc-album-strip")).toBeAttached();
    await page.evaluate(() => window.scrollTo(0, 0));
    await assertCover(page, ".ft-cover", ".gc-album-strip", "Ver fotografias");
    await expect(page.locator(".ft-cover-event")).toHaveText("Casamento / 12 de setembro de 2026");
    await page.goto(`/g/${folderId}`);
    await expect(page.locator(".ft-cover-event")).toHaveCount(0);
    await assertCover(page, ".ft-cover", ".gc-album-strip", "Ver fotografias");
  });
}

test("campos opcionais não deixam separadores nem deslocam o dia", async () => {
  const {eventLabel, readEvent, validateEvent} = await import("../../lib/project-event");
  expect(eventLabel(readEvent({ativo:true}))).toBe("");
  expect(eventLabel({tipo:"Ensaio",data:""})).toBe("Ensaio");
  expect(eventLabel({tipo:"",data:"2024-02-29"})).toBe("29 de fevereiro de 2024");
  expect(validateEvent({tipo:"",data:"2026-02-29"})).toBeNull();
  expect(validateEvent({tipo:"",data:""})).toEqual({tipo:"",data:""});
});

for (const [variant,align] of [["minimal","center"],["premium","left"],["tech","right"]]){
 test("composição da capa do projeto · "+variant,async({page})=>{
   await mock(page);
   await page.route("**/api/projeto/publico?**",route=>route.fulfill({json:{...project,projeto:{...project.projeto,heroEstilo:variant,evento:{tipo:"Ensaio",data:""}}}}));
   await page.goto("/p/projeto-tela-inteira");
   await expect(page.locator(".ft-cover-event")).toHaveText("Ensaio");
   await expect(page.locator(".ft-cover-copy")).toHaveCSS("text-align",align);
 });
}
