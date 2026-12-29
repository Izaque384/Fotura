import { expect, test } from "@playwright/test";

test("indicadores públicos entre recursos e planos, sem animação quando solicitada", async ({page}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.route("**/api/landing-numbers", route => route.fulfill({json:[5100,50,700]}));
  await page.goto("/pt");
  const stats = page.locator("#fluxo + .lp2-numbers");
  await expect(stats.locator("dt")).toHaveText(["Fotografias armazenadas","Galerias criadas","Downloads solicitados"]);
  await expect(stats.locator("dd [aria-hidden]")).toHaveText(["+5.100","+50","+700"]);
  await expect(page.locator(".lp2-numbers + #planos")).toHaveCount(1);
});

test("resposta pública contém somente três totais arredondados", async ({request}) => {
  const response = await request.get("/api/landing-numbers");
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  expect(data).toHaveLength(3);
  for (const n of data) {
    expect(Number.isSafeInteger(n)).toBe(true);
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n % (n >= 100 ? 100 : n >= 10 ? 10 : 1)).toBe(0);
  }
});
