import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`recursos interativos mantêm a altura e o acesso aos planos em ${width}px`, async ({page})=>{
    await page.setViewportSize({width,height:860});
    await page.route("https://images.unsplash.com/**",r=>r.abort());
    await page.goto("/pt");
    const footer=page.locator("footer");
    await expect(footer.locator(".lp2-footer-brand p")).toHaveText(await page.locator("h1").innerText());
    await expect(footer.locator("em")).toHaveCSS("font-style","italic");
    for(const [name,href] of [["Abertura cinematográfica","#abertura"],["Recursos","#fluxo"],["Planos","#planos"],["Dúvidas frequentes","#faq"]]){
      await expect(footer.getByRole("link",{name,exact:true})).toHaveAttribute("href",href);
      await expect(page.locator(href)).toHaveCount(1);
    }
    await expect(footer.getByRole("link",{name:"Central de ajuda"})).toHaveAttribute("href","/pt/ajuda");
    const section=page.locator("#fluxo");
    if(width>720)await page.locator("header").getByRole("link",{name:"Recursos"}).click();
    await section.scrollIntoViewIfNeeded();
    await expect(section.getByRole("heading",{level:2})).toHaveText("Cada detalhe, do seu jeito.");
    await expect(section.getByRole("article")).toHaveCount(6);
    await expect(section.locator(".lp2-demo-frame")).toHaveCount(0);
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const layout=()=>section.evaluate(el=>[el.getBoundingClientRect().height,(document.querySelector("#planos") as HTMLElement).offsetTop]);
    const before=await layout();
    const toggle=section.getByRole("switch");
    await expect(toggle).toHaveAttribute("aria-checked","true");
    await toggle.click();
    await expect(section.locator(".lf-stamp")).toHaveCSS("opacity","0");
    await toggle.press("Space");
    await expect(toggle).toHaveAttribute("aria-checked","true");
    const photo=section.getByRole("button",{name:"Foto 02"});
    await photo.click();
    await expect(photo).toHaveAttribute("aria-pressed","true");
    await expect(section.getByText("Favoritas · 3")).toBeVisible();
    await photo.click();
    await expect(section.getByText("Favoritas · 2")).toBeVisible();
    await section.getByRole("button",{name:"Verde"}).click();
    await expect(section.locator(".lf-brand")).toHaveCSS("background-color","rgb(52, 79, 70)");
    await section.getByRole("button",{name:"Sora"}).click();
    await expect(section.locator(".lf-brand strong")).toHaveCSS("font-family",/Sora/);
    await expect(section.locator(".lf-sale")).toContainText("R$ 40,00");
    await expect(section.locator(".lf-download")).toContainText("ZIP");
    expect(await section.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    // Amostra por mais tempo do que o ciclo de 5,2 s da antiga demonstração.
    const heights=await section.evaluate(el=>new Promise<number[]>(resolve=>{
      const sizes=[el.getBoundingClientRect().height];
      const observer=new ResizeObserver(()=>sizes.push(el.getBoundingClientRect().height));
      observer.observe(el);
      setTimeout(()=>{observer.disconnect();resolve(sizes)},5600);
    }));
    expect([...new Set(heights)]).toEqual([before[0]]);
    expect(await layout()).toEqual(before);
  });
}

for(const [locale,watermark,logoMark,originals,labels] of [
  ["pt","Marca d’água simples","Marca d’água com logo do estúdio","Download dos originais",["Capa personalizada","Marca-d’água","Venda de fotos extras","Seleção de favoritas","Identidade visual","Alta resolução"]],
  ["en","Simple watermark","Studio logo watermark","Download originals",["Custom cover","Watermark","Extra photos","Favorites","Studio branding","High resolution"]],
  ["es","Marca de agua sencilla","Marca de agua con logo del estudio","Descarga de originales",["Portada personalizada","Marca de agua","Fotos extra","Selección de favoritas","Identidad visual","Alta resolución"]],
] as const){
  test(`landing /${locale}: demonstração e recursos por idioma`,async({page})=>{
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("https://images.unsplash.com/**", route => route.abort());
    await page.goto("/" + locale);
    const prices = page.locator(".lp2-prices");
    await expect(prices.locator("li").filter({ hasText: "PIX" })).toHaveCount(locale === "pt" ? 1 : 0);
    if(locale==="pt")await expect(prices.locator("ul").nth(1)).toContainText("PIX");
    const free = prices.locator("ul").first();
    await expect(free).toContainText(watermark);
    await expect(free).not.toContainText(logoMark);
    await expect(prices.locator("ul").nth(1)).toContainText(logoMark);
    const compare=page.locator(".lp2-comparison");
    await compare.locator("summary").click();
    const yes=locale==="pt"?"Sim":locale==="es"?"Sí":"Yes";
    await expect(compare.getByRole("row").filter({hasText:watermark}).locator("td")).toHaveText([yes,yes,yes,yes]);
    await expect(compare.getByRole("row").filter({hasText:logoMark}).locator("td")).toHaveText([locale==="pt"?"Não":"No",yes,yes,yes]);
    await expect(compare.locator("tbody tr").nth(1).locator("td")).toHaveText([locale==="en"?"1.1 GB":"1,1 GB","11 GB","55 GB","110 GB"]);
    await expect(compare.getByRole("row").filter({hasText:"PIX"}).locator("td")).toHaveText(locale==="pt"?["Não","Sim","Sim","Sim"]:locale==="es"?["No","Sí","Sí","Sí"]:["No","Yes","Yes","Yes"]);
    await expect(compare.locator("tbody tr").last().locator("td")).toHaveText(locale==="pt"?["Não","Não","Não","Sim"]:["No","No","No",locale==="es"?"Sí":"Yes"]);
    await expect(free).toContainText(originals);
    await expect(free).toContainText("ZIP");
    const section=page.locator("#fluxo");
    await expect(section.getByRole("heading",{level:3})).toHaveText([...labels]);
    await expect(section.getByRole("switch")).toBeVisible();
    if(locale!=="pt")await expect(section).not.toContainText(/Marca-d’água|Seleção de favoritas|Mostrar marca-d’água|R\$|PIX|Seu cliente|Galeria completa/);
  });
}
