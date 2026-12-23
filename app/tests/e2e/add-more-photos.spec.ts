import {expect,test} from "@playwright/test";
import {mockProjectList} from "./project-list-fixture";
import {interruptedGalleries} from "../../lib/project-upload-guard";

test("aviso respeita reservas ativas, expiração, proprietário e variante",()=>{
  const now=Date.parse("2026-12-22T18:00:00Z");
  const pending={object_key:"studio/gallery/a.jpg",created_at:new Date(now-3600000).toISOString(),
    expires_at:new Date(now+3600000).toISOString(),upload_id:null};
  const multi={...pending,upload_id:"multipart"};
  expect([...interruptedGalleries([pending],"studio",now)]).toEqual(["gallery"]);
  expect([...interruptedGalleries([multi],"studio",now)]).toEqual([]);
  expect([...interruptedGalleries([multi],"studio",now+3600000)]).toEqual(["gallery"]);
  expect([...interruptedGalleries([pending,{...pending,object_key:"studio/gallery/b.jpg",created_at:new Date(now).toISOString()},
    {...pending,object_key:"studio/other/entrega/f.jpg"},{...pending,object_key:"another/other/a.jpg"}],"studio",now)]).toEqual([]);
});

for(const count of [0,1,3]){
  test(`adicionar à galeria com ${count} ${count===1?"foto":"fotos"} e voltar ao projeto`,async({page})=>{
    const {project}=await mockProjectList(page);
    const gallery="8a000000-0000-4000-8000-000000000003";
    await page.setViewportSize({width:390,height:760});
    const workspace={projeto:{id:project,nome:"Ensaio E2E",modelo:"ensaio",slug:"ensaio",publicRef:"ensaio-e2e",
      prova:true,criado_em:"2026-11-01T00:00:00Z",atualizado_em:"2026-11-01T00:00:00Z"},
      pastas:[{id:gallery,titulo:"Galeria E2E",etapa:"prova",visivel:true,prova:true,ordem:0,qtd:count,
        criado_em:"2026-11-01T00:00:00Z",envioInterrompido:count===3}],
      cliente:null,clientes:[],vendas:[],eventos:[],presets:[]};
    await page.route("**/api/projeto/workspace**",r=>r.fulfill({json:workspace}));
    await page.route("**/api/projeto/fotos?**",r=>{
      const q=new URL(r.request().url()).searchParams;
      expect(q.get("projeto")).toBe(project);
      expect(q.get("pasta")).toBe(gallery);
      return r.fulfill({json:{total:count,fotos:[]}});
    });
    await page.goto("/dashboard/projetos/"+project,{waitUntil:"domcontentloaded"});
    const main=page.getByRole("button",{name:count?"Adicionar mais fotos":"Enviar fotos",exact:true});
    await expect(main).toBeVisible();
    const retry=page.getByRole("button",{name:"Adicionar as fotos que faltaram"});
    if(count===3){
      await expect(page.getByText(/3 fotos já entraram nesta galeria/)).toBeVisible();
      await retry.click();
    }else if(count===1){
      await expect(retry).toHaveCount(0);
      await page.getByRole("button",{name:"Organizar fotos"}).click();
      const add=page.getByRole("dialog").getByRole("button",{name:"Adicionar fotos",exact:true});
      await expect(add).toBeInViewport();
      await add.click();
    }else await main.click();
    await expect(page).toHaveURL(new RegExp("/upload\\?galeria="+gallery+"&projeto="+project));
    await expect(page.getByText(count===0?"Esta galeria ainda não tem fotos.":count===1?"Esta galeria já tem 1 foto.":"Esta galeria já tem 3 fotos.")).toBeVisible();
    if(count)await expect(page.getByText(/sem apagar ou substituir/)).toBeVisible();
    await page.getByRole("button",{name:"Voltar para o projeto"}).click();
    await expect(main).toBeVisible();
  });
}
