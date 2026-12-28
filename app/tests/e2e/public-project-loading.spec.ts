import { expect, test } from "@playwright/test";
import fs from "node:fs";

const arquivo = fs.readFileSync("app/components/PublicProjectLoadingScreen.tsx", "utf8");

const payload = {
  projeto: {
    id: "1e86ef4c-501b-46e8-8ea9-8032554e9d9c",
    nome: "Ensaio ao pôr do sol",
    descricao: null,
    publicRef: "ensaio-1e86ef4c",
    capaUrl: null,
    temSenha: false,
    desbloqueado: true,
    linkExpirado: false,
    abertura: { ativo: false, estilo: "cinematografico", duracao: 21, frase: "", fotos: [], versao: "1" },
  },
  perfil: { nome: "Estúdio", logo: null, cor: "#111222" },
  pastas: [],
};

test("carregamento público é minimalista, responsivo e não depende de fotos privadas", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mediaRequests: string[] = [];
  page.on("request", request => {
    if (/\/api\/fotos\/(signed|preview)/.test(request.url())) mediaRequests.push(request.url());
  });
  let releaseResponse: () => void = () => {};
  const heldResponse = new Promise<void>((resolve) => { releaseResponse = resolve; });
  await page.route("**/api/projeto/publico?**", async (route) => {
    // Hold the API until the actual loading UI has been asserted. A fixed
    // 1400ms timeout was flaky under slow Next dev compilation in CI.
    await heldResponse;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
  });

  await page.goto("/p/ensaio-1e86ef4c", { waitUntil: "domcontentloaded" });
  const status = page.getByRole("status", { name: "Carregando fotografias" });
  try {
    await expect(status).toBeVisible();
    await expect(status).toHaveAttribute("aria-busy", "true");
    await expect(status.locator("img, video")).toHaveCount(0);
    expect(mediaRequests).toEqual([]);
    await expect(status.locator("[aria-hidden=true]").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await status.evaluate(el => el.getAnimations({subtree:true}).length)).toBe(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(status).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  } finally {
    // Release only *after* verifying all loading screen details.
    releaseResponse();
  }
  await expect(status).toHaveCount(0);
  await expect(page.getByText("Ensaio ao pôr do sol")).toBeVisible();
});

test("recurso respeita redução de movimento e não adiciona atrasos artificiais", () => {
  expect(arquivo).not.toMatch(/animation|<img|<video/);
  expect(arquivo).not.toContain("setTimeout");
  expect(arquivo).not.toContain("setInterval");
  const publicPage = fs.readFileSync("app/p/[slug]/page.tsx", "utf8");
  const routeLoading = fs.readFileSync("app/p/[slug]/loading.tsx", "utf8");
  expect(publicPage).toContain("if(carregando)return <PublicProjectLoadingScreen />");
  expect(routeLoading).toContain("<PublicProjectLoadingScreen />");
});
