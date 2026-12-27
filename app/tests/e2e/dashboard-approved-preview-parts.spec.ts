import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const dashboard = readFileSync("app/dashboard/page.tsx", "utf8");
const board = readFileSync("app/dashboard/StudioDelivery.tsx", "utf8");
const sidebar = readFileSync("app/MenuFotografo.tsx", "utf8");
const usage = readFileSync("app/dashboard/StorageUsageIndicator.tsx", "utf8");
const sidebarCss = readFileSync("app/internal-sidebar-premium.css", "utf8");
const overviewCss = readFileSync("app/dashboard/overview-premium.css", "utf8");
const layout = readFileSync("app/layout.tsx", "utf8");

test.describe("Painel real com elementos aprovados da prévia", () => {
  test("preserva estrutura e funcionalidades reais sem importar dados ilustrativos", () => {
    expect(dashboard).toContain('className="dash mf-shift ft-overview-premium"');
    expect(dashboard).toContain("<MenuFotografo />");
    expect(dashboard).toContain("<StorageUsageIndicator/>");
    expect(dashboard).not.toContain("DashboardActionCenter");
    expect(dashboard).toContain("calcularGraficosDashboard(projetosMetricos,galerias,selecoes,visaoGraficos)");
    expect(dashboard).toContain("setVisaoGraficos(\"pastas\")");
    const tools=readFileSync("app/StudioTools.tsx","utf8");
    expect(sidebar).toContain('aria-expanded={panel==="alerts"}');
    expect(tools).toMatch(/<DashboardActionCenter\s+notifications/);
    expect(tools).toContain("if (search || !uid || !count) return;");
    expect(tools).toContain("notif_visto_em: new Date().toISOString()");
    expect(tools).toContain("if (live && !error) read();");
    expect(dashboard).toContain("onClick={() => router.push(\"/dashboard/projetos?novo=1\")}");
    expect(board).toContain("<Picture url={p.capaUrl}");
    expect(board).toContain("function Picture(");
    expect(board).toContain("<Picture url={folder.capaUrl}");
    expect(board).toContain("onClick={() => go(p.path)}");
    expect(board).toContain('path: pix ? pendingSalesPath : "/dashboard/projetos/" + p.id');
    expect(dashboard).not.toContain("Estúdio Aurora");
    expect(dashboard).not.toContain("Dados ilustrativos");
    expect(dashboard).not.toContain("Seu trabalho, em números.");
    expect(dashboard).not.toContain("Etapa consolidada de cada projeto");
    expect(dashboard).not.toContain("criados nos últimos 6 meses");
    expect(dashboard).not.toContain("ÚLTIMOS 6 MESES");
  });

  test("menu conserva os botões, suas rotas e permissões", () => {
    const settings = readFileSync("app/configuracoes/page.tsx", "utf8");
    const portfolio = readFileSync("app/dashboard/portfolio/page.tsx", "utf8");
    const profile = readFileSync("app/perfil/page.tsx", "utf8");
    const account = sidebar.slice(sidebar.indexOf("const itensSecundarios"), sidebar.indexOf("function navegar"));
    expect([...account.matchAll(/rota: "([^"]+)"/g)].map(m => m[1])).toEqual(["/perfil","/configuracoes","/configuracoes?aba=planos","/ajuda"]);
    for (const route of ["/dashboard","/dashboard/clientes","/dashboard/projetos","/dashboard/atividade","/dashboard/vendas","/dashboard/portfolio"])
      expect(sidebar).toContain(`rota: "${route}"`);
    expect(sidebar).toContain('body?.admin === true && body.papel === "owner"');
    expect(sidebar.slice(sidebar.indexOf("<nav"), sidebar.indexOf("</nav>"))).not.toContain("/admin");
    expect(sidebar.slice(sidebar.indexOf('className="sn-tools"'), sidebar.indexOf('className="sn-profile"'))).toMatch(/admin &&[\s\S]*router\.push\("\/admin"\)/);
    expect(sidebar).toContain("supabase.auth.signOut()");
    expect(settings).toContain('useSearchParams().get("aba") === "planos"');
    expect(settings).toContain("<BillingPanel/>");
    expect(profile).not.toContain("<PortfolioEditor");
    expect(portfolio).toContain("<PortfolioEditor standalone");
    expect(sidebar).toContain('aria-current={appPathname===item.rota?"page":undefined}');
    expect(sidebar).toContain("router.push(withLocalePath(item.rota, locale))");
    expect(sidebarCss).not.toMatch(/\.mf-(?:nav|item|bottom)[^{}]*::before\s*\{\s*content\s*:/);
    expect(sidebarCss).toContain(".mf-side");
    expect(sidebarCss).toContain(".mf-top-user");
  });

  test("armazenamento usa dados reais e mantém o clique no plano", () => {
    expect(usage).toContain('fetch("/api/billing/usage"');
    expect(usage).toContain('className={`storage-usage${alerta');
    expect(usage).toContain("formatSize(usadoBytes)");
    expect(usage).toContain("onClick={() => router.push(\"/configuracoes?aba=planos\")}");
    expect(usage).toContain("${percentual}% de ${limiteGb} GB");
  });

  test("estilos importados e restritos ao panorama e ao menu", () => {
    expect(layout).toContain('import "./internal-sidebar-premium.css"');
    expect(layout).toContain('import "./dashboard/overview-premium.css"');
    expect(overviewCss).toContain(".ft-overview-premium");
    expect(overviewCss).toContain(".overview-section");
    expect(overviewCss).toContain(".daily-section");
    expect(overviewCss).toContain(".list-cover");
    expect(overviewCss).toContain("prefers-reduced-motion:reduce");
  });

  test("cabeçalho e capas do painel conservam os controles acessíveis", async ({ page }) => {
    await page.setContent(`<style>${sidebarCss}${overviewCss}</style>
      <div class="dash mf-shift ft-overview-premium">
        <aside class="mf-side"></aside><button class="mf-top-user">Perfil</button>
        <main class="ft-studio">
          <div class="studio-tools"><button class="storage-usage">Plano</button><button class="bell">Atividade</button></div>
          <div class="list-cover"><img alt=""></div>
        </main>
      </div>`);
    await expect(page.locator(".mf-side")).toHaveCSS("background-color", "rgb(23, 23, 29)");
    await expect(page.locator(".mf-top-user")).toHaveCSS("width", "47px");
    await expect(page.locator(".list-cover img")).toHaveCSS("object-fit", "cover");
    await expect(page.locator(".list-cover")).toHaveCSS("border-top-left-radius", "10px");
    await expect(page.locator(".bell")).toHaveCSS("width", "47px");
    await expect(page.locator(".storage-usage")).toHaveCSS("border-top-left-radius", "13px");
  });
});
