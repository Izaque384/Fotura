import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { translate, translatePreservingWhitespace } from "../../lib/i18n";

test("hero mantém o espaço antes e depois do destaque em itálico", async ({ page }) => {
  const home = readFileSync("app/HomeClient.tsx", "utf8");
  const source = home.match(/<h1>\{t\("Sua fotografia merece uma"\)\}[\s\S]*?<\/h1>/)?.[0];
  expect(source).toBeDefined();
  const { outputText } = ts.transpileModule(`const title = ${source};`, {
    compilerOptions: { jsx: ts.JsxEmit.React },
  });
  const titleHtml = renderToStaticMarkup(new Function("React", "t", outputText + ";return title;")(React, (text: string) => text));
  const css = readFileSync("app/landing-editorial.css", "utf8");
  await page.setContent(`<style>${css}</style><div class="lp2"><section class="lp2-hero lp2-hero-cinematic"><div class="lp2-hero-copy">${titleHtml}</div></section></div>`);
  const title = page.locator(".lp2-hero h1");
  const expected = "Sua fotografia merece uma entrega à altura.";
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(title).toBeVisible();
    expect(await title.textContent()).toBe(expected);
    await expect(title.locator(".lp2-gradient-word")).toHaveCSS("font-style", "italic");
    await expect(title.locator(".lp2-gradient-word")).toHaveCSS("margin-right", "0px");
  }
});

test("a atividade mostra a data e o horário sem separador isolável", () => {
  const dashboard = readFileSync("app/dashboard/StudioDelivery.tsx", "utf8");
  const time = dashboard.match(/<time dateTime=\{e\.criado_em\}>[\s\S]*?<\/time>/)?.[0];
  expect(time).toBeDefined();
  expect(time).not.toContain("·");
  expect(time).toContain('display:"block",whiteSpace:"nowrap"');
  expect(time).toContain("eventTime(e.criado_em)");
});

test("os separadores protegidos preservam os espaços e as traduções", async ({ page }) => {
  const label = "Plano grátis disponível · seu cliente não precisa criar conta";
  const protectedLabel = label.replaceAll(" · ", "\u00a0·\u00a0");
  for (const locale of ["pt", "en", "es"] as const) {
    const translated = translate(locale, label).replaceAll(" · ", "\u00a0·\u00a0");
    expect(translatePreservingWhitespace(locale, protectedLabel)).toBe(translated);
  }

  await page.setContent('<div id="meta" style="font:14px Arial"></div>');
  const meta = page.locator("#meta");
  await meta.evaluate((el, text) => { el.textContent = text; }, protectedLabel);
  for (const width of [95, 125, 160, 200, 260]) {
    expect(await meta.evaluate((el, width) => {
      (el as HTMLElement).style.width = width + "px";
      const node = el.firstChild!;
      const dot = node.textContent!.indexOf("·");
      const y = (i: number) => {
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        return range.getBoundingClientRect().top;
      };
      return y(dot - 2) === y(dot) && y(dot + 2) === y(dot);
    }, width)).toBe(true);
  }
});
