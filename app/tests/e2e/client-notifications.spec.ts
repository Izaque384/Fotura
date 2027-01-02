import { mockProjectList } from "./project-list-fixture";
import { expect, test } from "@playwright/test";
import { NextRequest, NextResponse } from "next/server";
import ts from "typescript";
import { readFileSync } from "node:fs";
import * as crypto from "node:crypto";
import * as delivery from "../../lib/delivery-state";
import * as display from "../../lib/pix-display";
import { extrasWarning } from "../../lib/extras-availability";

const gallery = "01234567-1234-4567-8888-0123456789ab";
const order = "12345678-1234-4567-8888-123456789abc";
const owner = "photographer";
const photos = ["one.jpg","two.jpg"];
type Row = Record<string,unknown>;
type Handler = (req:NextRequest)=>Promise<Response>;

// Run real route and message code with isolated storage and no provider network.
function fixture() {
  const mails: {to:string[];subject:string;html:string;from:string;key:string}[]=[];
  const pushes: {url:string;corpo:string}[]=[];
  const rows: Record<string,Row> = {
    galerias:{id:gallery,user_id:owner,titulo:"Ensaio <Ana>",cliente_id:"client",prova:true,etapa:"prova",limite:1,venda_extras_ativa:true,preco_foto_extra_centavos:1200},
    clientes:{id:"client",email:"client@example.org",user_id:owner},
    selecoes:{galeria:gallery,finalizada:false,fotos:photos},
    vendas_fotos:{id:order,galeria:gallery,fotografo_id:owner,provedor:"pix_direto",qtd_extras:1,valor_total_centavos:1200,fotos:photos},
    assinaturas:{user_id:owner,status:"active",plano_codigo:"essencial"},
    pix_perfis:{fotografo_id:owner,chave:"pix"},perfis:{id:owner,nome_estudio:"Studio"},
  };
  const db = {
    auth:{getUser:()=>({data:{user:{id:owner}}}),admin:{getUserById:(id:string)=>({data:{user:{id,email:"owner@example.org"}}})}},
    rpc:(_:string,{acao}:{acao:string})=>{
      const sale=rows.vendas_fotos;
      if(acao==="criar")sale.status="aguardando_pix";
      else if(acao==="informar"&&sale.status==="aguardando_pix")sale.status="pendente";
      else if(sale.status==="pendente"&&["aprovar","recusar"].includes(acao)){
        sale.status=acao==="aprovar"?"pago":"recusado";
        sale.pago_em=new Date().toISOString();
      }else return {data:null};
      return {data:order};
    },
    from(table:string){
      const row=rows[table];
      let matches=true;
      let patch:Row={};
      return {
        select(){return this;},
        eq(field:string,value:unknown){
          if(table==="push_subscriptions")return {data:value===owner?[{endpoint:"push",auth:"auth",p256dh:"key"}]:[]};
          matches &&= row?.[field]===value;
          return this;
        },
        not(field:string,_op:string,value:unknown){matches &&= row[field]!==value;return this;},
        update(values:Row){patch=values;return this;},
        insert(values:Row){if(values.evento==="pix_notification_recipient")rows[table]=values;return {};},
        maybeSingle(){return {data:matches&&row?{...Object.assign(row,patch)}:null};},
      };
    },
  };
  const env={RESEND_API_KEY:"test",SUPABASE_SERVICE_ROLE_KEY:"test",NEXT_PUBLIC_VAPID_PUBLIC_KEY:"public",VAPID_PRIVATE_KEY:"private"};
  const services:Record<string,unknown>={
    "node:crypto":crypto, "pix-display":display, "delivery-state":delivery,
    "web-push":{sendNotification:(_:unknown,payload:string)=>pushes.push(JSON.parse(payload))},
    server:{NextRequest,NextResponse},"supabase-server":{createServiceClient:()=>db},
    validation:{uuidValido:()=>true},"request-security":{requisicaoMesmoOrigin:()=>true},
    "date-only":{dataCalendarioExpirada:()=>false},"rate-limit":{consumirRateLimit:()=>true},
    "selection-body":{selectionBody:(req:NextRequest)=>req.json()},
    "gallery-media-catalog":{listarCatalogoGaleriaHibrido:()=>({data:photos.map(nome=>({nome}))})},
    pix:{pixPayload:()=>"code"},"pix-order.server":{latestPix:()=>({id:order})},
  };
  function load(file:string){
    const compiled=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,
    }});
    const result:Record<string,Handler>={};
    const send=(_:string,init:{headers:Record<string,string>;body:string})=>{
      mails.push({...JSON.parse(init.body),key:init.headers["Idempotency-Key"]});
      return Response.json({id:"accepted"});
    };
    new Function("require","exports","process","fetch","crypto",compiled.outputText)(
      (id:string)=>services[id.split("/").pop()!],result,{env},send,{randomUUID:()=>order});
    return result;
  }
  services["client-notifications.server"]=load("lib/client-notifications.server.ts");
  const selection=load("app/api/galeria/selecao/route.ts");
  const checkout=load("app/api/vendas/checkout/route.ts");
  function invoke(handler:Handler,body:Row){
    return handler(new NextRequest("https://example.org/api",{method:"POST",headers:{authorization:"Bearer test"},
      body:JSON.stringify({galeria:gallery,...body})}));
  }
  const select=(finalizada:boolean)=>invoke(selection.POST,{finalizada,fotos:[photos[0]]});
  const pix=(acao:string)=>invoke(["aprovar","recusar"].includes(acao)?checkout.PATCH:checkout.POST,{acao,pedido:order,preco:1200,fotos:photos});
  return {select,pix,rows,mails,pushes,env};
}

test("rascunho não avisa e reenvio da finalização não duplica e-mail sem push",async()=>{
  const f=fixture();
  f.env.VAPID_PRIVATE_KEY="";
  expect((await f.select(false)).ok).toBeTruthy();
  expect(f.mails).toHaveLength(0);
  expect((await f.select(true)).ok).toBeTruthy();
  expect((await f.select(true)).status).toBe(409);
  expect(f.mails).toHaveLength(1);
  expect(f.mails[0].to).toEqual(["owner@example.org"]);
  expect(f.mails[0].from).toContain("contato@foturax.com.br");
  expect(f.mails[0].html).toContain("Ensaio &lt;Ana&gt;");
  expect(f.mails[0].html).toContain("/dashboard/entrega/"+gallery);
  expect(f.mails[0].html).toContain("1 foto");
  expect(f.mails[0].key).toContain(gallery);
  expect(f.pushes).toHaveLength(0);
});

for(const action of ["aprovar","recusar"])test("Já paguei e "+action+" usam transições únicas e destinatários separados",async()=>{
  const f=fixture();
  expect((await f.pix("criar")).ok).toBeTruthy();
  expect(f.mails).toHaveLength(0);
  expect((await f.pix("informar")).ok).toBeTruthy();
  expect((await f.pix("informar")).status).toBe(409);
  expect(f.mails).toHaveLength(1);
  expect(f.mails[0].to).toEqual(["owner@example.org"]);
  expect(f.mails[0].html).toContain("12,00");
  expect(f.pushes).toHaveLength(1);
  expect(f.pushes[0].url).toContain("/dashboard/vendas?filtro=pendente");
  expect(f.pushes[0].corpo).toContain("1 foto extra");
  expect((await (await f.pix(action)).json()).clienteAvisado).toBe(true);
  expect((await f.pix(action)).status).toBe(409);
  const client=f.mails.filter(m=>m.to[0]==="client@example.org");
  expect(client).toHaveLength(1);
  expect(client[0].html).toContain(action==="aprovar"?"Aguarde":"antes de tentar novamente");
  expect(client[0].html).not.toContain("/dashboard");
  expect(f.mails.filter(m=>m.subject==="Seleção finalizada!")).toHaveLength(action==="aprovar"?1:0);
});

test("mudança de cliente, endereço ou proprietário impede envio sem desfazer a decisão",async()=>{
  for(const changes of [{email:"other@example.org"},{user_id:"other"},{id:"other"}]){
    const f=fixture();
    await f.pix("criar");await f.pix("informar");
    Object.assign(f.rows.clientes,changes);
    expect(await (await f.pix("recusar")).json()).toEqual({ok:true,clienteAvisado:false});
    expect(f.mails).toHaveLength(1);
  }
});

test("painel explica a indisponibilidade e aponta a correção sem expor o motivo na galeria",()=>{
  expect(extrasWarning(true,false,true,1200,1)?.href).toContain("planos");
  expect(extrasWarning(true,true,false,1200,1)?.href).toBe("/perfil#pix");
  expect(extrasWarning(true,true,true,99,1)?.section).toBe("vendas");
  expect(extrasWarning(true,true,true,100,0)?.section).toBe("selecao");
  expect(extrasWarning(true,true,true,100,1)).toBeNull();
  expect(extrasWarning(false,false,false,null,0)).toBeNull();
  const page=readFileSync("app/dashboard/projetos/[id]/page.tsx","utf8");
  expect(page).toContain("avisoExtras.reason");
  expect(page).toContain("avisoExtras.action");
  expect(readFileSync("app/g/[slug]/page.tsx","utf8")).toContain("As fotos extras estão indisponíveis no momento.");
});

test("projeto com extras ativos mostra o motivo no resumo e abre a correção de preço",async({page})=>{
  const {project}=await mockProjectList(page);
  const comercial={assinaturaAtiva:true,planoCodigo:"essencial",planoComVendas:false,pixConfigurado:false,vendaFotosDisponivel:false};
  await page.route("**/api/projeto/workspace**",r=>r.fulfill({json:{
    comercial, projeto:{id:project,nome:"Ensaio",modelo:"ensaio",prova:true,limite:2,venda_extras_ativa:true,
      preco_foto_extra_centavos:0,publicRef:"ensaio",criado_em:"2026-11-01T00:00:00Z"},
    pastas:[{id:gallery,titulo:"Prova",etapa:"prova",visivel:true,prova:true,ordem:0,qtd:3,criado_em:"2026-11-01T00:00:00Z"}],
    clientes:[],cliente:null,vendas:[],eventos:[],presets:[],
  }}));
  await page.goto("/dashboard/projetos/"+project);
  const warning=page.locator(".commercial-warning").filter({hasText:"Venda de fotos extras indisponível"});
  await expect(warning).toContainText("Essencial");
  await expect(warning.getByRole("link")).toHaveAttribute("href","/configuracoes?aba=planos");
  comercial.planoComVendas=true;
  await page.reload();
  await expect(warning).toContainText("chave PIX");
  await expect(warning.getByRole("link")).toHaveAttribute("href","/perfil#pix");
  comercial.pixConfigurado=comercial.vendaFotosDisponivel=true;
  await page.reload();
  await expect(warning).toContainText("R$ 1,00");
  await warning.getByRole("button",{name:"Ajustar preço"}).click();
  await expect(page.getByLabel(/Preço por foto extra neste projeto/)).toBeVisible();
});

test("falha do provedor não reabre pedido nem falha a finalização",async()=>{
  const f=fixture();
  await f.pix("criar");
  await f.pix("informar");
  f.env.RESEND_API_KEY="";
  expect(await (await f.pix("aprovar")).json()).toEqual({ok:true,clienteAvisado:false});
  expect((await f.pix("aprovar")).status).toBe(409);
  const s=fixture();
  s.env.RESEND_API_KEY="";
  expect((await s.select(true)).ok).toBe(true);
  expect(s.pushes[0].url).toContain("/dashboard/entrega/");
});
