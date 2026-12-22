import { mockProjectList } from "./project-list-fixture";
import { expect, test } from "@playwright/test";
import fs from "node:fs";

const detalhe = fs.readFileSync("app/dashboard/projetos/[id]/page.tsx", "utf8");
const cssDoProjeto = detalhe.match(/const css=`([\s\S]*?)`;\s*$/)?.[1];

test("métricas compartilhadas permanecem legíveis no desktop e mobile", async ({ page }) => {
  await mockProjectList(page);
  await page.goto("/dashboard/projetos",{waitUntil:"domcontentloaded"});
  for(const width of [1280,390]){
    await page.setViewportSize({width,height:844});
    const summary=page.getByRole("region",{name:"Resumo em números"});
    await expect(summary).toBeVisible();
    await expect(summary.getByText("Galerias criadas")).toBeVisible();
    await expect(summary.getByText("1",{exact:true})).toHaveCount(3);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  }
});

test("cards fotográficos não repetem a descrição e abrem o projeto pelo cartão inteiro", async ({page}) => {
  const {project}=await mockProjectList(page);
  await page.goto("/dashboard/projetos",{waitUntil:"domcontentloaded"});
  const card=page.locator(".project-card");
  const link=card.getByRole("link",{name:"Abrir projeto Ensaio E2E"});
  await expect(link).toHaveAttribute("href",`/dashboard/projetos/${project}`);
  await expect(card.getByText("3 fotos finais")).toBeVisible();
  await expect(card.getByText("Descrição pesquisável")).toHaveCount(0);
  const search=page.getByRole("searchbox",{name:"Buscar projetos"});
  await search.fill("Descrição pesquisável");
  await expect(link).toBeVisible();
  await search.fill("sem correspondência");
  await expect(link).toHaveCount(0);
  await search.clear();
  await expect(link).toBeVisible();
  await expect(card.locator("img")).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/projetos/${project}$`));
});

test("capa e visão geral do projeto cabem no mobile sem rolagem horizontal", async ({ page }) => {
  expect(cssDoProjeto).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0}*{box-sizing:border-box}${cssDoProjeto}</style>
    <main class="pw-page"><div class="pw-shell"><div class="pw-overview-grid">
      <article class="pw-overview-card pw-project-summary">
        <div class="pw-summary-cover"><img width="1920" height="2880" alt="Capa" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1920' height='2880'/%3E" /></div>
        <div class="pw-summary-copy"><span>VISÃO GERAL</span><h2>Entregue</h2>
          <p>Uma celebração de amor, encontros e memórias que serão carregadas pela vida toda.</p>
          <div class="pw-summary-meta"><span>6 publicadas</span><span>6 entregues</span></div>
          <button class="pw-link-button">Gerenciar pastas</button>
        </div>
      </article>
      <article class="pw-overview-card">Link do cliente</article>
    </div></div></main>`);
  const metrics = await page.evaluate(() => {
    const card = document.querySelector(".pw-project-summary")!.getBoundingClientRect();
    const cover = document.querySelector(".pw-summary-cover")!.getBoundingClientRect();
    const copy = document.querySelector(".pw-summary-copy")!.getBoundingClientRect();
    return { scroll: document.documentElement.scrollWidth, viewport: window.innerWidth, cardRight: card.right, coverHeight: cover.height, coverWidth: cover.width, copyTop: copy.top, coverBottom: cover.bottom };
  });
  expect(metrics.scroll).toBeLessThanOrEqual(metrics.viewport + 1);
  expect(metrics.cardRight).toBeLessThanOrEqual(metrics.viewport + 1);
  expect(metrics.coverHeight).toBeLessThanOrEqual(270);
  expect(metrics.coverWidth).toBeLessThanOrEqual(metrics.viewport - 28);
  expect(metrics.copyTop).toBeGreaterThanOrEqual(metrics.coverBottom);
});


test("próximo passo centraliza o bloco de texto na coluna livre, sem encostar na foto", async ({ page }) => {
  const refinado = fs.readFileSync("app/dashboard/project-workspace-refined.css", "utf8");
  const visual = fs.readFileSync("app/internal-visual-system.css", "utf8");
  await page.setViewportSize({width: 1000, height: 800});
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0}*{box-sizing:border-box}${refinado}${visual}${cssDoProjeto}</style>
    <main class="pw-page mf-shift"><article class="pw-overview-card pw-project-summary" style="width:min(100%,840px);margin:auto">
      <div class="pw-summary-cover"><img width="1920" height="2880" alt="Capa" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1920' height='2880'/%3E"/></div>
      <div class="pw-summary-copy"><span>PRÓXIMO PASSO</span><h2>Envie o link para o cliente</h2><p>As fotografias estão disponíveis. Confira e compartilhe o projeto com o cliente.</p><button class="pw-link-button">Compartilhar</button></div>
    </article></main>`);
  const card=page.locator(".pw-project-summary");
  const copy=page.locator(".pw-summary-copy");
  const cover=page.locator(".pw-summary-cover");
  const metrics=await card.evaluate(el=>{
    const card=el.getBoundingClientRect();
    const style=getComputedStyle(el);
    const cover=el.querySelector(".pw-summary-cover")!.getBoundingClientRect();
    const copy=el.querySelector(".pw-summary-copy")!.getBoundingClientRect();
    const columnLeft=cover.right+parseFloat(style.columnGap);
    const columnRight=card.right-parseFloat(style.paddingRight)-parseFloat(style.borderRightWidth);
    return {gap:copy.left-cover.right,centerDelta:Math.abs((copy.left+copy.right-columnLeft-columnRight)/2),verticalDelta:Math.abs((copy.top+copy.bottom-cover.top-cover.bottom)/2)};
  });
  expect(metrics.gap).toBeGreaterThanOrEqual(20);
  expect(metrics.centerDelta).toBeLessThanOrEqual(2);
  expect(metrics.verticalDelta).toBeLessThanOrEqual(2);
  await expect(copy).toHaveCSS("text-align","left");
  await page.setViewportSize({width:390,height:844});
  const mobileCover=(await cover.boundingBox())!;
  const mobileCopy=(await copy.boundingBox())!;
  expect(mobileCopy.y).toBeGreaterThanOrEqual(mobileCover.y+mobileCover.height);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
});
