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
    await expect(page.locator("#pw-entrega")).toContainText(count===1?"Galeria principal · 1 foto":"Galeria principal · 3 fotos");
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
    await expect(dialog).toContainText("cliente@example.invalid em 22/12/2026");
    await expect(dialog.locator("[data-panel-action=primary]")).toHaveCount(1);
  });
}

test("autenticação mantém espaços, gradiente e foco de teclado",async({page})=>{
  await page.goto("/login");
  await expect(page.locator(".ft-auth-story-title")).toHaveText("Sua fotografia merece uma entrega à altura.");
  const submit=page.getByRole("button",{name:"Entrar",exact:true});
  await expect(submit).toHaveCSS("background-image",/linear-gradient/);
  await expect(submit).toHaveCSS("border-radius","12px");
  await submit.focus();
  await expect(submit).toHaveCSS("outline-style","solid");
});

test("criação usa o diálogo compartilhado e diferencia a ação indisponível",async({page})=>{
  await mockProjectList(page);
  await page.goto("/dashboard/projetos",{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:/Novo projeto/}).first().click();
  const dialog=page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS("border-radius","20px");
  await expect(page.locator(".modal:has(.create-panel)")).toHaveCSS("backdrop-filter",/blur/);
  const create=dialog.getByRole("button",{name:"Criar projeto"});
  await expect(create).toBeDisabled();
  await expect(create).toHaveCSS("background-image","none");
  await expect(create).toHaveCSS("cursor","not-allowed");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
