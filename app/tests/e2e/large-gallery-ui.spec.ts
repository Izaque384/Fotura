import {expect,test} from "./local-gallery-fixture";
import {gunzipSync} from "node:zlib";

for(const width of [390,1440]){
  test("grade progressiva e seleção de 5000 em "+width,async({page})=>{
    test.setTimeout(90000);
    page.on("pageerror",error=>console.warn("Gallery runtime:",error.message.slice(0,160)));
    await page.setViewportSize({width,height:850});
    const img="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"/>');
    const fotos=Array.from({length:5000},(_,i)=>({nome:"evento-fotura-casamento-"+i+".jpg",thumb:img,url:img,largura:800,altura:600}));
    await page.route("**/api/galeria/publica**",r=>r.fulfill({json:{
      galeria:{titulo:"Evento",prova:true,etapa:"prova",limite:0,temSenha:false,desbloqueada:true,assistenteAtivo:false},
      perfil:{nome:"Teste",logo:null,cor:"#222222"},selecao:null,listas:[]
    }}));
    await page.route("**/api/fotos/signed**",r=>r.fulfill({json:{fotos,capaUrl:null}}));
    let saved:string[]=[];
    await page.route("**/api/galeria/selecao",async r=>{
      const data=r.request().postDataBuffer()!;
      saved=JSON.parse((data[0]===31?gunzipSync(data):data).toString()).fotos;
      await r.fulfill({json:{ok:true}});
    });
    await page.goto("/pt/g/00000000-0000-4000-8000-000000000001");
    await expect(page.locator(".gc-card").first()).toBeAttached();
    expect(await page.locator(".gc-card").count()).toBeLessThan(5000);
    await page.getByLabel("Mais opções").click();
    await page.getByRole("button",{name:"Selecionar todas",exact:true}).click();
    await expect.poll(()=>saved.length).toBe(5000);
    expect(saved.at(-1)).toBe(fotos.at(-1)?.nome);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  });
}
