import { expect, test, type Page } from "@playwright/test";
import { PLANOS_FOTURA } from "../../lib/billing-plans";
import { mockProjectList } from "./project-list-fixture";

async function signupRedirect(page: Page) {
  await page.route("**/auth/v1/signup**", route => route.fulfill({json:{id:"fixture"}}));
  await page.locator("#login-email").fill("landing@example.invalid");
  await page.locator("#login-senha").fill("fixture-pass-123");
  await page.getByRole("checkbox").check();
  const request = page.waitForRequest("**/auth/v1/signup**");
  await page.locator(".ft-auth-submit").click();
  return new URL((await request).url()).searchParams.get("redirect_to");
}

test("cada plano pago leva seu código ao cadastro e à confirmação", async ({page}) => {
  await page.goto("/pt");
  for (const plan of Object.values(PLANOS_FOTURA).filter(p => (p.precoMensalCentavos ?? 0) > 0)) {
    await expect(page.locator("#planos").getByRole("link",{name:"Escolher "+plan.nome})).toHaveAttribute("href","/pt/login?modo=cadastro&plano="+plan.codigo);
  }
  await page.locator("#planos").getByRole("link",{name:"Escolher Essencial"}).click();
  await expect(page.getByText("Plano Essencial",{exact:true})).toBeVisible();
  expect(await signupRedirect(page)).toBe("https://foturax.com.br/pt/login?confirmado=1&plano=essencial");
});

test("cadastro grátis mantém a confirmação sem plano", async ({page}) => {
  await page.goto("/pt");
  const free = page.locator("#planos").getByRole("link",{name:"Começar grátis"});
  await expect(free).toHaveAttribute("href","/pt/login?modo=cadastro");
  await free.click();
  expect(await signupRedirect(page)).toBe("https://foturax.com.br/pt/login?confirmado=1");
});

test("código inválido é descartado no cadastro", async ({page}) => {
  await page.goto("/pt/login?modo=cadastro&plano=inexistente");
  expect(await signupRedirect(page)).toBe("https://foturax.com.br/pt/login?confirmado=1");
});

test("plano indicado é destacado sem abrir checkout", async ({page}) => {
  await mockProjectList(page);
  await page.route("**/api/billing/status", r=>r.fulfill({json:{plano:{codigo:"gratis"},status:"active"}}));
  await page.route("**/api/billing/usage", r=>r.fulfill({json:{uso:{galeriasAtivas:0,clientes:0}}}));
  const checkout:string[]=[];
  page.on("request", r=>{if(r.url().includes("/api/billing/checkout")) checkout.push(r.url())});
  await page.route("**/auth/v1/token**", r=>r.fulfill({json:{
    access_token:"fixture-token", refresh_token:"fixture-refresh", token_type:"bearer", expires_in:3600,
    user:{id:"8a000000-0000-4000-8000-000000000001",email:"studio@example.invalid",user_metadata:{language:"pt"}}
  }}));
  await page.goto("/pt/login?confirmado=1&plano=essencial");
  await expect(page.getByText("Plano Essencial",{exact:true})).toBeVisible();
  await page.locator("#login-email").fill("studio@example.invalid");
  await page.locator("#login-senha").fill("fixture-pass-123");
  await page.locator(".ft-auth-submit").click();
  await expect(page).toHaveURL(/configuracoes[?]aba=planos&plano=essencial$/);
  await expect(page.locator(".plan.featured .plan-name")).toHaveText("Essencial");
  await expect(page.locator(".plan.featured .recommended")).toHaveText("PLANO ESCOLHIDO");
  await expect(page.locator(".plan.featured .plan-btn")).toBeEnabled();
  expect(checkout).toEqual([]);
});
