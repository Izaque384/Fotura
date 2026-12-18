// Run in a disposable Node process from app/. Only external I/O is replaced.
// No server, real customer data, real credentials or network access required.
const ts=require("typescript");
const fs=require("node:fs");
const assert=require("node:assert/strict");
const {NextRequest}=require("next/server");
const {gzipSync}=require("node:zlib");
const {test}=require("node:test");
const Module=require("node:module");
const load=Module._load;
Module._load=function(name,...args){
  if(name==="server-only")return {};
  return load.call(this,name,...args);
};
require.extensions[".ts"]=(m,path)=>m._compile(ts.transpileModule(fs.readFileSync(path,"utf8"),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
}).outputText,path);
Object.assign(process.env,{
  NEXT_PUBLIC_SUPABASE_URL:"https://fixture.invalid",SUPABASE_SERVICE_ROLE_KEY:"test",
  R2_ACCOUNT_ID:"0".repeat(32),R2_ACCESS_KEY_ID:"1".repeat(32),R2_SECRET_ACCESS_KEY:"2".repeat(64),
  R2_MEDIA_BUCKET:"fotura-media",NEXT_PUBLIC_VAPID_PUBLIC_KEY:"",VAPID_PRIVATE_KEY:""
});
const folder="00000000-0000-4000-8000-000000000078";
const gallery="00000000-0000-4000-8000-000000000077",owner="00000000-0000-4000-8000-000000000012";
const selection=require("../app/api/galeria/selecao/route.ts");
const lists=require("../app/api/galeria/listas/route.ts");
const sign=require("../app/api/fotos/selecao-proprietario/route.ts");
const download=require("../app/api/galeria/download/route.ts");
const manager=require("../app/api/projeto/fotos/route.ts");
const galleryInfo={id:gallery,user_id:owner,prova:true,etapa:"prova",download_ativo:true,download_completo:true,visivel:true};
let state,files,list,legacy,registry;
const json=data=>Response.json(data);
global.fetch=async(input,init={})=>{
 const url=new URL(input.url||input),q=url.searchParams;
 assert.equal(url.hostname,"fixture.invalid");
 const offset=Number(q.get("offset")),limit=Number(q.get("limit"));
 const rows=a=>json(a.slice(offset,offset+Math.min(317,limit||317)));
 const method=init.method||"GET";
 const body=init.body?JSON.parse(init.body):null;
 switch(url.pathname){
 case "/auth/v1/user":return json({id:new Headers(init.headers).get("authorization")==="Bearer owner"?owner:"other"});
 case "/rest/v1/galerias":
   if(q.get("id")==="eq."+folder){
     assert.equal(q.get("projeto_id"),"eq."+gallery);
     assert.equal(q.get("user_id"),"eq."+owner);
     return json([{...galleryInfo,id:folder}]);
   }
   return json(q.has("user_id")&&q.get("user_id")!=="eq."+owner?[]:[galleryInfo]);
 case "/rest/v1/rpc/consume_api_rate_limit":return json(true);
 case "/rest/v1/rpc/listar_fotos_galeria_storage":
   assert.equal(body.p_user,owner);
   if(body.p_galeria===folder)return rows(legacy.map(x=>({...x,nome:"second-"+x.nome})));
   assert.equal(body.p_galeria,gallery);
   return rows(legacy);
 case "/rest/v1/fotura_media_objects":
   if(q.get("object_key").startsWith("in.")){
     const known=new Set(registry.map(row=>row.object_key));
     return json(q.get("object_key").slice(4,-1).split(",")
       .filter(key=>known.has(key.replace("/thumbs/","/"))).map(object_key=>({object_key})));
   }
   assert.equal(q.get("owner_id"),"eq."+owner);
   if(q.get("object_key")==="like."+owner+"/"+folder+"/%")return rows([]);
   assert.equal(q.get("object_key"),"like."+owner+"/"+gallery+"/%");
   return rows(registry);
 case "/rest/v1/galeria_foto_metadata":return json([]);
 case "/rest/v1/selecoes":
   if(method==="PATCH"){
     assert.equal(q.get("finalizada"),"not.is.true");
     if(state.finalizada)return json([]);
     state={...state,...body};
   }else if(method==="POST")state=body;
   return json(state?[state]:[]);
 case "/rest/v1/selecao_listas":list=body;return json([body]);
 case "/rest/v1/produto_eventos":return json({});
 case "/storage/v1/object/sign/fotos":
   assert.ok(body.paths.length<=200);
   assert.ok(body.paths.every(key=>key.startsWith(owner+"/"+gallery+"/")||key.startsWith(owner+"/"+folder+"/")));
   return json(body.paths.map(path=>({path,signedURL:"/synthetic/"+path})));
 default:throw Error(url.pathname);
 }
};
function send(api,body,method="POST"){
 return api[method](new NextRequest("https://example.test/test",{method,headers:{"Content-Type":"application/gzip"},body:gzipSync(JSON.stringify({galeria:gallery,...body}))}));
}
const request=(token,extra="")=>new NextRequest("https://example.test/test?galeria="+gallery+extra,{headers:{Authorization:"Bearer "+token}});
for(const n of [500,501,1000,3000,5000])test("routes "+n,async()=>{
 state=null;Object.assign(galleryInfo,{prova:true,etapa:"prova",limite:0,venda_extras_ativa:false,tem_senha:false});
 files=Array.from({length:n},(_,i)=>"photo"+i+".jpg");
 legacy=files.slice(0,n>>1).map(nome=>({nome,bytes:3}));
 registry=files.slice(n>>1).map(name=>({object_key:owner+"/"+gallery+"/"+name,bytes:3,created_at:"2026-10-01"}));
 const snapshot={fotos:files,comentarios:Object.fromEntries(files.map(x=>[x,"Favorita"]))};
 assert.equal((await send(selection,snapshot)).status,200);
 assert.equal(state.fotos.length,n);
 assert.equal((await send(lists,{...snapshot,id:gallery},"PATCH")).status,200);
 assert.deepEqual(list.fotos,files);
 assert.deepEqual(list.comentarios,snapshot.comentarios);
 assert.equal((await sign.GET(request("other"))).status,404);
 const result=await (await sign.GET(request("owner"))).json();
 assert.deepEqual(result.fotos.map(x=>x.nome),files);
 assert.ok(result.fotos[0].original.includes("/synthetic/"));
 assert.ok(result.fotos.at(-1).original.includes("X-Amz-Signature"));
 const last=await manager.GET(request("owner","&projeto="+gallery+"&pasta="+gallery+"&offset="+(n-1)));
 const data=await last.json();
 assert.equal(data.fotos.length,1);assert.equal(data.hasMore,false);
 const second=await manager.GET(request("owner","&projeto="+gallery+"&pasta="+folder+"&offset="+(legacy.length-1)));
 const lastLegacy=await second.json();
 assert.equal(lastLegacy.fotos.length,1);assert.equal(lastLegacy.hasMore,false);
 assert.ok(lastLegacy.fotos[0].nome.startsWith("second-"));
 galleryInfo.limite=10;
 assert.equal((await send(selection,snapshot)).status,400);
 Object.assign(galleryInfo,{venda_extras_ativa:true,preco_foto_extra_centavos:200});
 assert.equal((await send(selection,{...snapshot,finalizada:true})).status,402);
 galleryInfo.limite=0;
 assert.equal((await send(selection,{...snapshot,fotos:[...files,"foreign.jpg"],finalizada:true})).status,400);
 assert.equal((await send(selection,{...snapshot,finalizada:true})).status,200);
 assert.equal((await send(selection,snapshot)).status,409);
 galleryInfo.tem_senha=true;
 assert.equal((await send(selection,snapshot)).status,401);
 galleryInfo.tem_senha=false;
 Object.assign(galleryInfo,{prova:false,etapa:"entrega",download_pin_hash:"required"});
 assert.equal((await download.GET(request("guest","&formato=plano"))).status,401);
 galleryInfo.download_pin_hash=null;
 const plan=await (await download.GET(request("guest","&formato=plano"))).json();
 assert.equal(plan.total,n);assert.equal(plan.partes,Math.ceil(n/200));
 Object.assign(galleryInfo,{prova:true,etapa:"prova"});
});
