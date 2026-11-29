import { expect, test } from "@playwright/test";
import fs from "node:fs";

const listagem = fs.readFileSync("app/dashboard/projetos/page.tsx", "utf8");
const detalhe = fs.readFileSync("app/dashboard/projetos/[id]/page.tsx", "utf8");
const cssDaListagem = listagem.match(/const css=`([\s\S]*?)`;\s*$/)?.[1];
const cssDoProjeto = detalhe.match(/const css=`([\s\S]*?)`;\s*$/)?.[1];

test("métricas aparecem no desktop e somem somente no mobile", async ({ page }) => {
  expect(cssDaListagem).toBeTruthy();
  expect(listagem).toContain('className="stats"');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1"><style>${cssDaListagem}</style><main class="projects-page"><section class="stats"><div class="stat">3 projetos</div><div class="stat">8 pastas</div></section></main>`);
  await expect(page.locator(".stats")).toHaveCSS("display", "grid");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".stats")).toBeHidden();
});

test("cards fotográficos não repetem a descrição e abrem o projeto pelo cartão inteiro", () => {
  expect(listagem).not.toContain('<p>{p.descricao||clienteNome(p.cliente_id)}</p>');
  expect(listagem).toContain('className="project-meta"');
  // A descrição segue disponível para busca e edição, mas não ocupa os cards.
  expect(listagem).toContain('(p.descricao??"").toLocaleLowerCase');
  expect(listagem).toContain('value={descricao}');
  expect(listagem).toContain('className="project-list project-grid"');
  expect(listagem).toContain('<Link className="project-card" href={`/dashboard/projetos/${p.id}`}');
  expect(listagem).not.toContain('Visualização dos projetos');
  expect(listagem).not.toContain('setProjetoDetalhes');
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
