import {expect,test} from "@playwright/test";
import {mockProjectList} from "./project-list-fixture";
import {deleteProofs, validPhotoBatch} from "../../lib/delete-gallery-photos";

const scope={owner:"studio",project:"project",gallery:"album",names:["a.jpg","b.jpg"]};
function storage(blocked="",stage="prova",variant="principal"){
  const changes:string[]=[];
  const db={
    from(table:string){
      const query={
        data:table==="fotura_media_objects"?["a.jpg","b.jpg"].flatMap(name=>
          ["","thumbs/"].map(dir=>({object_key:"studio/album/"+(variant==="entrega"?"entrega/":"")+dir+name}))):table===blocked?[{}]:[],
        error:null,
        select(){return query},eq(){return query},in(){return query},limit(){return query},
        maybeSingle(){return {data:{etapa:stage,prova:variant==="entrega",entrega_publicada_em:stage==="entrega"?"2026-12-01":null},error:null}},
        update(){changes.push(table);return query},delete(){changes.push(table);return query}
      };
      return query;
    },
    rpc(){return {in:()=>({data:[],error:null})}}
  };
  return {db:db as unknown as Parameters<typeof deleteProofs>[0],changes};
}

test("exclusão recusa caminhos, nomes repetidos e lotes inválidos",()=>{
  for(const names of [[],["../a"],["thumbs/a"],["entrega"],["a","a"],Array.from({length:11},(_,i)=>String(i))])
    expect(validPhotoBatch(names)).toBe(false);
  expect(validPhotoBatch(scope.names)).toBe(true);
});

test("protege seleções, listas, vendas, entregas e fotos fora da galeria",async()=>{
  for(const [table,stage] of [["selecoes","prova"],["selecao_listas","prova"],["vendas_fotos","prova"],
    ["galeria_foto_metadata","prova"],["","entrega"],["","preparando_entrega"],["","prova"]]){
    const {db,changes}=storage(table,stage);
    const result=await deleteProofs(db,!table&&stage==="prova"?{...scope,names:["outra.jpg"]}:scope,async key=>{changes.push(key)});
    expect(result.status).toBe(409);
    expect(changes).toEqual([]);
  }
});

test("falha parcial informa apenas os originais e miniaturas removidos",async()=>{
  const {db,changes}=storage();
  const result=await deleteProofs(db,scope,async key=>{
    if(key.endsWith("b.jpg"))throw Error();
    changes.push(key);
  });
  expect(result.status).toBe(503);
  expect(result.body.excluidas).toEqual(["a.jpg"]);
  expect(changes).toEqual(["studio/album/thumbs/a.jpg","studio/album/a.jpg","galerias","galeria_projetos","galeria_foto_metadata","fotura_media_objects"]);
});

test("gerenciador confirma, cancela e exclui só as fotos marcadas sem remover a galeria",async({page})=>{
  const {project}=await mockProjectList(page);
  const gallery="8a000000-0000-4000-8000-000000000003";
  await page.setViewportSize({width:390,height:760});
  let names=["a.jpg","b.jpg","c.jpg"];
  const batches:string[][]=[];
  await page.route("**/api/projeto/workspace**",r=>r.fulfill({json:{
    projeto:{id:project,nome:"Ensaio E2E",modelo:"ensaio",slug:"ensaio",publicRef:"ensaio-e2e",prova:true,
      criado_em:"2026-11-01T00:00:00Z",atualizado_em:"2026-11-01T00:00:00Z"},
    pastas:[{id:gallery,titulo:"Ensaio",etapa:"prova",visivel:true,prova:true,ordem:0,qtd:3,criado_em:"2026-11-01T00:00:00Z"}],
    cliente:null,clientes:[],vendas:[],eventos:[],presets:[]
  }}));
  await page.route("**/api/projeto/fotos**",async r=>{
    if(r.request().method()==="GET")return r.fulfill({json:{total:names.length,capa:names.includes("a.jpg")?"a.jpg":null,fotos:names.map(nome=>({nome,thumb:null}))}});
    expect(r.request().method()).toBe("DELETE");
    const data=r.request().postDataJSON();
    expect(data).toMatchObject({projeto:project,pasta:gallery,confirmar:true});
    batches.push(data.fotos);
    names=names.filter(n=>!data.fotos.includes(n));
    await r.fulfill({json:{excluidas:data.fotos}});
  });
  await page.goto("/dashboard/projetos/"+project);
  await page.getByRole("button",{name:"Gerenciar fotos"}).click();
  const tiles=page.locator(".ft-photo-tile");
  await expect(tiles).toHaveCount(3);
  const remove=page.locator(".ft-photo-delete");
  await expect(remove).toBeDisabled();
  await tiles.first().click();
  await tiles.last().click();
  await remove.click();
  const dialog=page.getByRole("dialog",{name:"Excluir 2 fotos?"});
  await expect(dialog).toContainText("A capa atual também será removida.");
  await dialog.getByRole("button",{name:"Cancelar"}).click();
  expect(batches).toHaveLength(0);
  await remove.click();
  await dialog.getByRole("button",{name:"Excluir fotos"}).click();
  await expect(tiles).toHaveCount(1);
  expect(batches).toEqual([["a.jpg","c.jpg"]]);
  await tiles.first().click();
  await remove.click();
  await page.getByRole("dialog",{name:"Excluir 1 foto?"}).getByRole("button",{name:"Excluir foto"}).click();
  await expect(page.getByText("Nenhuma foto nesta galeria.")).toBeVisible();
  expect(batches[1]).toEqual(["b.jpg"]);
  await expect(page.getByRole("button",{name:"Adicionar fotos",exact:true})).toBeVisible();
});

test("entrega exige confirmação individual e preserva a prova de mesmo nome",async()=>{
  for(const variant of ["principal","entrega"] as const){
    const {db,changes}=storage("vendas_fotos","entrega",variant);
    const delivery={variant,publishedAt:"2026-12-01"};
    const remove=async(key:string)=>{changes.push(key)};
    const single={...scope,names:["a.jpg"],delivery};
    expect((await deleteProofs(db,{...scope,delivery},remove)).status).toBe(400);
    expect((await deleteProofs(db,{...single,delivery:{...delivery,publishedAt:null}},remove)).status).toBe(409);
    expect((await deleteProofs(db,{...single,delivery:{...delivery,variant:variant==="principal"?"entrega":"principal"}},remove)).status).toBe(409);
    expect(changes).toEqual([]);
    expect((await deleteProofs(db,single,remove)).body.excluidas).toEqual(["a.jpg"]);
    const base=variant==="entrega"?"studio/album/entrega/":"studio/album/";
    expect(changes).toEqual([base+"thumbs/a.jpg",base+"a.jpg","galerias","galeria_projetos","galeria_foto_metadata","fotura_media_objects"]);
  }
});
