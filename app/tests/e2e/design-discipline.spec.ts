import {expect,test} from "@playwright/test";
import {mockProjectList} from "./project-list-fixture";

for(const count of [1,3]){
  test(`projeto com ${count} ${count===1?"foto":"fotos"} mantém a concordância e confirma a cópia no rodapé`,async({page})=>{
    const {project}=await mockProjectList(page);
    await page.setViewportSize({width:count===1?390:1280,height:640});
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,"clipboard",{configurable:true,value:{
        writeText:async(text:string)=>{sessionStorage.setItem("clipboard-test",text)}
      }});
    });
    const photos=Array.from({length:count},(_,i)=>`imagem-${i}.jpg`);
    const pastas=[{id:"8a000000-0000-4000-8000-000000000003",titulo:"Ensaio",ordem:0,
      visivel:true,etapa:"prova",prova:true,qtd:count,criado_em:"2026-11-01T00:00:00Z",
      selecao:{fotos:photos,comentarios:Object.fromEntries(photos.map(name=>[name,"Amei"])),finalizada:true}}];
    await page.route("**/api/projeto/**",route=>route.fulfill({json:{
      projeto:{id:project,nome:"Ensaio E2E",modelo:"ensaio",slug:"ensaio",publicRef:"ensaio-e2e",
        prova:true,criado_em:"2026-11-01T00:00:00Z",atualizado_em:"2026-11-01T00:00:00Z",
        convite_email:"cliente@example.invalid",convite_enviado_em:"2026-12-22T16:00:00Z"},
      pastas,cliente:null,clientes:[],vendas:[],eventos:[],presets:[],comercial:{envioEmail:true}
    }}));
    await page.goto("/dashboard/projetos/"+project,{waitUntil:"domcontentloaded"});
    await expect(page.getByRole("heading",{name:"Ensaio E2E"})).toBeVisible();
    await expect(page.locator(".pw-selection p")).toHaveText(count===1?"1 escolhida · 1 comentário":"3 escolhidas · 3 comentários");
    await expect(page.locator("#pw-entrega .pw-delivery-list article strong")).toHaveText("Galeria principal");
    await expect(page.locator("#pw-entrega .panel-delivery strong")).toHaveText("0 de 1 galeria");
    await expect(page.locator("#pw-entrega .pw-delivery-list article")).not.toContainText(/\b\d+\s+fotos?\b/i);
    await expect(page.locator(".panel-metrics > div").filter({has:page.getByText("Provas",{exact:true})})).toHaveText(`${count} Provas`);
    await expect(page.locator(".pw-project-info-badge").filter({hasText:/^Galeria única$/})).toHaveCount(1);
    const copy=page.getByRole("button",{name:"Copiar nomes"});
    await copy.scrollIntoViewIfNeeded();
    await copy.click();
    const toast=page.locator(".ft-toast").filter({hasText:"Seleção copiada."});
    await expect(toast).toBeVisible();
    expect(await page.evaluate(()=>scrollY)).toBeGreaterThan(0);
    expect(await page.evaluate(()=>sessionStorage.getItem("clipboard-test"))).toContain("imagem-0.jpg");
    await expect(toast).toBeInViewport();
    const box=(await toast.boundingBox())!;
    expect(box.y+box.height).toBeGreaterThan(520);
    expect(box.width).toBeLessThan(page.viewportSize()!.width);
    await page.mouse.move(1,1);
    await expect(toast).toHaveCount(0,{timeout:8500});
    await page.getByRole("button",{name:"Compartilhar",exact:true}).click();
    const dialog=page.getByRole("dialog",{name:"Revisar e compartilhar projeto"});
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".ft-share-details")).toHaveCount(0);
    const wa=dialog.getByRole("link",{name:/WhatsApp/});
    const mail=dialog.getByRole("button",{name:/Reenviar convite/});
    await expect(wa).toBeVisible();
    await expect(mail).toBeVisible();
    expect((await wa.boundingBox())!.y).toBeCloseTo((await mail.boundingBox())!.y,0);
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    const time=await page.evaluate(()=>new Intl.DateTimeFormat("pt-BR",{hour:"2-digit",minute:"2-digit"}).format(new Date("2026-12-22T16:00:00Z")));
    await expect(dialog.getByRole("status")).toHaveText(`Último convite enviado para cliente@example.invalid em 22 de dez. de 2026, ${time}.`);
  });
}

test("autenticação mantém espaçamento e tipografia editorial",async({page})=>{
  await page.goto("/login");
  await expect(page.locator(".ft-auth-story-title")).toHaveText("Sua fotografia merece uma entrega à altura.");
  await expect(page.locator(".ft-auth-title")).toHaveCSS("font-family",/Georgia/);
  await page.goto("/esqueci-senha");
  await expect(page.locator(".ft-auth-title")).toHaveCSS("font-family",/Sora/);
});

for(const width of [390,1280]){
  test("criação exibe campos essenciais sem rolar em "+width,async({page})=>{
    await mockProjectList(page);
    await page.setViewportSize({width,height:680});
    await page.goto("/dashboard/projetos?novo=1",{waitUntil:"domcontentloaded"});
    const body=page.locator(".create-panel .create-body");
    await expect(body).toBeVisible();
    await expect(body.locator(".create-fields-row input")).toBeInViewport();
    await expect(body.locator(".create-fields-row select")).toBeInViewport();
    await expect(body.locator(".project-model-choice").last()).toBeInViewport({ratio:0.99});
    expect(await body.evaluate(el=>el.scrollTop)).toBe(0);
  });
}
