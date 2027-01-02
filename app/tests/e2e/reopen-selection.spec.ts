import {test,expect,type Page} from "@playwright/test";
import {mockProjectList} from "./project-list-fixture";
import {emptyGalleryMessage} from "../../lib/gallery-guidance";

const id="00000000-0000-4000-8000-000000000001";
const revision="2026-12-22T00:00:00Z";
const chosen={galeria:id,fotos:["a.jpg"],comentarios:{"a.jpg":"Manter em cores"},atualizado_em:revision};
const image="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480"/></svg>');

async function gallery(page:Page,stage:string,empty=false,deadline:string|null=null){
  const meta={titulo:"Ensaio",etapa:stage,prova:stage!=="entrega",entregaPublicadaEm:stage==="entrega"?revision:null,
    limite:2,prazo:deadline,temSenha:false,desbloqueada:true,linkExpirado:false,assistenteAtivo:false,downloadAtivo:false};
  const selection={...chosen,finalizada:stage==="selecao_finalizada"};
  await page.route("**/api/galeria/publica**",r=>r.fulfill({json:{
    galeria:meta,perfil:{nome:"Estúdio",cor:"#222"},selecao:empty?null:selection,
  }}));
  await page.route("**/api/fotos/signed**",r=>r.fulfill({json:{
    fotos:empty?[]:["a.jpg","b.jpg"].map(nome=>({nome,url:image,thumb:image})),capaUrl:null,
  }}));
  await page.route("**/api/analytics/event",r=>r.fulfill({json:{ok:true}}));
  await page.goto("/g/"+id,{waitUntil:"domcontentloaded"});
  return {meta,selection};
}

test("cliente volta a editar, conserva foto e comentário e finaliza de novo",async({page})=>{
  const saves: typeof chosen[]=[];
  await page.route("**/api/galeria/selecao",r=>{
    const payload=r.request().postDataJSON();
    if(payload.finalizada)saves.push(payload);
    return r.fulfill({json:{ok:true}});
  });
  const {meta,selection}=await gallery(page,"selecao_finalizada");
  await expect(page.getByText("Seleção enviada — 1 foto")).toBeVisible();
  await expect(page.getByRole("button",{name:"Reabrir seleção"})).toHaveCount(0);
  meta.etapa="prova";
  selection.finalizada=false;
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await page.getByRole("button",{name:"Selecionar foto 02",exact:true}).click({timeout:25000});
  await page.getByRole("button",{name:"Revisar seleção"}).click();
  const review=page.getByRole("dialog",{name:"Revise sua seleção"});
  await expect(review.getByText("Manter em cores")).toBeVisible();
  await review.getByRole("button",{name:"Finalizar seleção"}).click();
  await expect.poll(()=>saves.length).toBe(1);
  expect(saves[0].fotos).toEqual(["a.jpg","b.jpg"]);
  expect(saves[0].comentarios).toEqual(chosen.comentarios);
});

test("prazo encerrado orienta o cliente sem liberar a edição",async({page})=>{
  await gallery(page,"prova",false,"2020-01-01");
  await expect(page.getByText(/Entre em contato com o fotógrafo para solicitar mais tempo/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Revisar seleção"})).toHaveCount(0);
});

for(const [stage,notice] of [
  ["prova","Ainda não há fotos para escolher"],
  ["preparando_entrega","As fotos finais ainda não foram publicadas"],
  ["entrega","A entrega foi publicada, mas não há fotos disponíveis"],
]){
  test("galeria vazia em "+stage,async({page})=>{
    await gallery(page,stage,true);
    await expect(page.locator(".gc-empty")).toContainText(notice);
  });
}

test("a data de publicação prevalece sobre a etapa divergente",()=>{
  expect(emptyGalleryMessage({etapa:"prova",entregaPublicadaEm:revision},true)).toContain("A entrega foi publicada");
});

test("fotógrafo confirma a galeria e a revisão antes de reabrir",async({page})=>{
  const {project}=await mockProjectList(page);
  let open=false;
  const calls:unknown[]=[];
  await page.route("**/api/projeto/workspace**",r=>r.fulfill({json:{
    projeto:{id:project,nome:"Ensaio",modelo:"ensaio",prova:true,publicRef:"ensaio",criado_em:revision},
    pastas:[{id,titulo:"Provas",prova:true,etapa:open?"prova":"selecao_finalizada",visivel:true,ordem:0,qtd:2,
      criado_em:revision,selecao:{...chosen,finalizada:!open}}],
    clientes:[],cliente:null,vendas:[],eventos:[],presets:[],
  }}));
  await page.route("**/api/galeria/entrega",r=>{
    calls.push(r.request().postDataJSON());open=true;
    return r.fulfill({json:{ok:true}});
  });
  await page.goto("/dashboard/projetos/"+project);
  const trigger=page.locator("#pw-selecao").getByRole("button",{name:"Reabrir seleção"});
  await trigger.click();
  const dialog=page.getByRole("dialog",{name:"Reabrir seleção?"});
  await dialog.getByRole("button",{name:"Cancelar"}).click();
  expect(calls).toHaveLength(0);
  await trigger.click();
  await dialog.getByRole("button",{name:"Reabrir seleção"}).click();
  await expect.poll(()=>calls.length).toBe(1);
  expect(calls[0]).toEqual({acao:"reabrir",galeria:id,revisao:revision});
  await expect(page.locator("#pw-selecao")).toContainText("Aguardando cliente");
  await expect(trigger).toHaveCount(0);
});

test("link público sem sessão do fotógrafo não reabre a seleção",async({request})=>{
  const res=await request.post("/api/galeria/entrega",{
    data:{acao:"reabrir",galeria:id,revisao:revision},
  });
  expect(res.status()).toBe(401);
});
