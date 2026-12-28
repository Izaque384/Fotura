import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const css = readFileSync("app/studio.css", "utf8");
const system = readFileSync("app/internal-visual-system.css", "utf8");

test("as capas mudam de três colunas para duas e uma sem recortar o conteúdo", async ({page}) => {
  await page.setContent(`<style>*{box-sizing:border-box}${system}${css}</style>
    <main class="mf-shift projects-page" data-studio="projects">
      <div class="project-list project-grid">
        ${'<a class="project-card"><div class="project-cover"></div></a>'.repeat(3)}
      </div>
    </main>`);
  for (const [width,columns] of [[1440,3],[1024,2],[768,2],[390,1],[320,1]]) {
    await page.setViewportSize({ width,height:900 });
    const grid = page.locator(".project-grid");
    expect(await grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(columns);
    expect(await grid.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect((await page.locator(".project-cover").first().boundingBox())!.height).toBeGreaterThan(165);
  }
});

test("as ações de venda e o preço permanecem acessíveis na largura mínima", async ({page}) => {
  await page.setViewportSize({width:320,height:800});
  await page.setContent(`<style>*{box-sizing:border-box}.sales-row{display:grid}.sales-card{overflow:hidden}${css}</style>
    <main class="mf-shift sales-page" data-studio="sales">
      <section class="sales-card">
        <article class="sales-row">
          <div>Retratos de família</div><div>32 fotos</div><div class="sales-value">R$ 1.280,00</div>
          <div>Pagamento pendente</div><div>12/12/2026</div>
          <div class="sales-actions"><button class="sales-action">Detalhes</button>
            <button class="sales-action">Ver seleção</button><button class="sales-action">Galeria</button></div>
        </article>
      </section>
    </main>`);
  await expect(page.locator(".sales-action")).toHaveCount(3);
  for(const el of await page.locator(".sales-action,.sales-value").all()) await expect(el).toBeInViewport({ratio:1});
  expect(await page.locator(".sales-card").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("o novo estilo depende da marcação da área interna", async ({page}) => {
  await page.setContent(`<style>${css}</style><main><div class="studio-page-header">Galeria</div>
    <div class="project-list project-grid"></div><div class="ft-photo-grid"></div></main>`);
  for (const el of await page.locator("main>div").all()) await expect(el).toHaveCSS("display","block");
});
