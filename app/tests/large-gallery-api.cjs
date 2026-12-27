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
  FOTURA_ZIP_SECRET:"z".repeat(40), FOTURA_ZIP_WORKER_URL:"https://zip.invalid",
  NEXT_PUBLIC_SUPABASE_URL:"https://fixture.supabase.co",SUPABASE_SERVICE_ROLE_KEY:"test",
  R2_ACCOUNT_ID:"0".repeat(32),R2_ACCESS_KEY_ID:"1".repeat(32),R2_SECRET_ACCESS_KEY:"2".repeat(64),
  R2_MEDIA_BUCKET:"fotura-media",NEXT_PUBLIC_VAPID_PUBLIC_KEY:"",VAPID_PRIVATE_KEY:""
});
const folder="00000000-0000-4000-8000-000000000078";
const gallery="00000000-0000-4000-8000-000000000077",owner="00000000-0000-4000-8000-000000000012";
const selection=require("../app/api/galeria/selecao/route.ts");
const lists=require("../app/api/galeria/listas/route.ts");
const sign=require("../app/api/fotos/selecao-proprietario/route.ts");
const download=require("../app/api/galeria/download/route.ts");
const delivery=require("../app/api/galeria/entrega/route.ts");
const grid=require("../app/api/fotos/signed/route.ts");
const covers=require("../app/api/dashboard/covers/route.ts");
const manager=require("../app/api/projeto/fotos/route.ts");
const galleryInfo={id:gallery,user_id:owner,prova:true,etapa:"prova",download_ativo:true,download_completo:true,visivel:true};
let state,files,list,legacy,registry,expired,opened;
const json=data=>Response.json(data);
global.fetch=async(input,init={})=>{
 const url=new URL(input.url||input),q=url.searchParams;
 if(url.hostname.endsWith(".r2.cloudflarestorage.com")||url.pathname.includes("/synthetic/")){
   if(url.hostname!=="fixture.supabase.co")assert.ok(q.has("X-Amz-Signature"));
   assert.ok(url.pathname.includes(owner+"/"+gallery+"/"));
   if(!expired){expired=true;return new Response("expired",{status:403})}
   opened.push(url.pathname.split("/").at(-1));
   return new Response("abc");
 }
 assert.equal(url.hostname,"fixture.supabase.co");
 const offset=Number(q.get("offset")),limit=Number(q.get("limit"));
 const rows=a=>json(a.slice(offset,offset+Math.min(317,limit||317)));
 const method=init.method||"GET";
 const body=init.body?JSON.parse(init.body):null;
 switch(url.pathname){
 case "/auth/v1/user":return json({id:new Headers(init.headers).get("authorization")==="Bearer owner"?owner:"other"});
 case "/rest/v1/clientes":return json([{nome:"Cliente",email:"cliente@example.test"}]);
 case "/rest/v1/perfis":return json([]);
 case "/rest/v1/assinaturas":return json([{plano_codigo:"studio",status:"active"}]);
 case "/rest/v1/galerias":
   if(method==="PATCH"){
     assert.equal(q.get("user_id"),"eq."+owner);
     if(q.has("revisao_sequencia"))assert.equal(q.get("revisao_sequencia"),"eq."+galleryInfo.revisao_sequencia);
     Object.assign(galleryInfo,body);
     return json([{id:gallery}]);
   }
   if(q.get("select")==="id,capa,etapa,prova,entrega_publicada_em"){
     assert.equal(q.get("user_id"),"eq."+owner);
     return rows([{...galleryInfo,capa:files.at(-1)}]);
   }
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
   if(body.p_variante==="entrega")return rows(files.map(x=>({nome:"final-"+x,bytes:3})));
   return rows(legacy);
 case "/rest/v1/fotura_media_objects":
   if(q.has("object_key") && q.getAll("object_key").some(x=>x.startsWith("not.like."))){
     const cursor=q.getAll("object_key").find(x=>x.startsWith("gt."))?.slice(3)||"";
     assert.equal(q.get("owner_id"),"eq."+owner);
     return rows(registry.filter(x=>x.object_key>cursor).sort((a,b)=>a.object_key<b.object_key?-1:1));
   }
   if(q.get("object_key").startsWith("in.")){
     const known=new Set(registry.map(row=>row.object_key));
     return json(q.get("object_key").slice(4,-1).split(",")
       .filter(key=>known.has(key.replace("/thumbs/","/"))).map(object_key=>({object_key})));
   }
   assert.equal(q.get("owner_id"),"eq."+owner);
   if(q.get("object_key")==="like."+owner+"/"+folder+"/%")return rows([]);
   if(q.get("object_key")==="like."+owner+"/"+gallery+"/entrega/%")return rows([]);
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
 const grade=await (await grid.GET(request("guest","&modo=grade"))).json();
 assert.equal(grade.fotos.length,n);
 assert.ok(grade.fotos.every(x=>x.thumb.includes("/thumbs/")&&x.thumb===x.url));
 assert.equal((await grid.GET(request("guest","&modo=originais"))).status,403);
 const dashboard=await (await covers.GET(request("owner"))).json();
 assert.equal(dashboard.covers[gallery].name,files.at(-1));
 assert.equal(dashboard.covers[gallery].count,n);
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
 assert.equal((await delivery.GET(request("other"))).status,404);
 const prepared=await (await delivery.GET(request("owner"))).json();
 assert.equal(prepared.finais.length,n);
 assert.equal(prepared.selecionadas.length,n);
 assert.ok(prepared.selecao.finalizada);
 galleryInfo.tem_senha=true;
 assert.equal((await send(selection,snapshot)).status,401);
 galleryInfo.tem_senha=false;
 Object.assign(galleryInfo,{prova:false,etapa:"entrega",download_pin_hash:"required"});
 assert.equal((await download.GET(request("guest","&formato=plano"))).status,401);
 galleryInfo.download_pin_hash=null;
 const plan=await (await download.GET(request("guest","&formato=plano"))).json();
 assert.equal(plan.total,n);assert.equal(plan.partes,Math.ceil(n/200));
 const getZip=suffix=>download.GET(new NextRequest("https://example.test"+plan.url+suffix));
 assert.equal((await getZip("&parte="+(plan.partes+1))).status,400);
 const worker=require("../../workers/gallery-zip/index.ts").default;
 const prev=global.fetch;
 const env={FOTURA_ZIP_SECRET:process.env.FOTURA_ZIP_SECRET,PREVIEW_ORIGIN:"https://example.test",
   PHOTOS:{async get(key){
     assert.ok(registry.some(f=>f.object_key===key));
     opened.push(key.split("/").at(-1));
     return {size:3,body:new Response("abc").body};
   }}};
 global.fetch=async(input,init)=>{
   const url=new URL(input.url||input);
   if(url.hostname==="example.test"){
     assert.equal(url.pathname,"/api/galeria/download");
     return download.POST(new NextRequest(url,init));
   }
   return prev(url,init);
 };
 try{
   for(const part of [1,plan.partes]){
     expired=false;opened=[];
     const redirect=await getZip("&parte="+part);
     assert.equal(redirect.status,303);
     assert.equal(redirect.body,null);
     const location=new URL(redirect.headers.get("location"));
     assert.equal(location.origin,"https://zip.invalid");
     const bare=new NextRequest("https://example.test/api/galeria/download",{method:"POST",headers:{"x-zip-ticket":location.searchParams.get("ticket")}});
     assert.equal((await download.POST(bare)).status,403);
     const response=await worker.fetch(new Request(location),env);
     assert.equal(response.status,200);
     const archive=Buffer.from(await response.arrayBuffer());
     assert.equal(archive.readUInt32LE(),0x04034b50);
     assert.equal(archive.readUInt32LE(archive.length-22),0x06054b50);
     if(part===1)assert.ok(expired);
     assert.equal(new Set(opened).size,part===1?200:n-200*(plan.partes-1));
   }
 }finally{global.fetch=prev;}
 const removed=registry.pop();
 assert.equal((await getZip("")).status,409);
 registry.push(removed);
 Object.assign(galleryInfo,{prova:true,etapa:"prova"});
});

test("R2 client: 5000 files, disconnected after PUTs, expired session, retry without duplicate",async()=>{
 const {enviarFotoR2Piloto}=require("../lib/r2-photo-upload-client.ts");
 const {runUploadQueue}=require("../lib/upload-queue.ts");
 const prev=global.fetch, xhr=global.XMLHttpRequest;
 const writes=new Set(),confirmed=new Set(),partial=[];
 let prepared=0,connected=false,active=0,peak=0;
 try{
   global.XMLHttpRequest=class{
     upload={};
     open(method,url){assert.equal(method,"PUT");this.url=url}
     setRequestHeader(k,v){if(k==="If-None-Match")assert.equal(v,"*")}
     send(blob){
       assert.ok(!writes.has(this.url));
       writes.add(this.url);
       peak=Math.max(peak,++active);
       blob.text().then(value=>{
         assert.equal(value,this.url);
         active--;this.status=200;this.onload();
       });
     }
   };
   global.fetch=async(url,opts)=>{
     assert.equal(url,"/api/fotos/r2");
     const b=JSON.parse(opts.body);
     if(b.acao==="preparar"){
       prepared++;
       return json({nome:b.nome,ticket:b.nome,original:{url:b.nome},thumb:{url:"thumb-"+b.nome}});
     }
     if(b.acao==="confirmar"){
       if(!connected && b.ticket==="20.jpg")return new Response(null,{status:401});
       confirmed.add(b.ticket);
       if(!connected && b.ticket==="50.jpg")throw Error("lost acknowledgement");
       return json({ok:true,nome:b.ticket});
     }
     if(b.acao==="verificar")throw Error("offline");
     throw Error(b.acao);
   };
   const upload=arquivo=>enviarFotoR2Piloto({arquivo,galeria:gallery,variante:"entrega",
     token:async()=>connected?"renewed":"initial",thumb:new Blob(["thumb-"+arquivo.name]),
     largura:1,altura:1,progresso:()=>{}});
   const inputs=Array.from({length:5000},(_,i)=>new File([i+".jpg"],i+".jpg",{type:"image/jpeg"}));
   await runUploadQueue(inputs,async file=>{try{await upload(file)}catch{partial.push(file)}},async()=>{});
   assert.equal(partial.length,2);
   connected=true;
   await runUploadQueue(partial,upload,async()=>{});
   assert.deepEqual([confirmed.size,writes.size,prepared,peak],[5000,10000,5000,3]);
 }finally{global.fetch=prev;global.XMLHttpRequest=xhr}
});

function ownerWrite(api,method,body){
 return api[method](new NextRequest("https://example.test/test",{method,headers:{Authorization:"Bearer owner","Content-Type":"application/json"},body:JSON.stringify(body)}));
}
test("upload order, drag, grid and comment on a non-selected photo",async()=>{
 files=["c.jpg","a.jpg","b.jpg"];legacy=files.map(nome=>({nome,bytes:3}));registry=[];
 Object.assign(galleryInfo,{prova:true,etapa:"prova",revisao_sequencia:0,ordem_fotos:"upload"});
 const batch={acao:"lote",variante:"principal",pasta:gallery,fotos:["a.jpg","b.jpg","c.jpg"]};
 assert.equal((await ownerWrite(manager,"PATCH",{...batch,fotos:["foreign.jpg"]})).status,409);
 assert.equal((await ownerWrite(manager,"PATCH",batch)).status,200);
 assert.deepEqual(galleryInfo.sequencia_principal,batch.fotos);
 assert.equal((await ownerWrite(manager,"PATCH",{pasta:gallery,acao:"moverFoto",foto:"c.jpg",alvo:"b.jpg"})).status,200);
 for(const result of [await grid.GET(request("guest","&modo=grade")),await manager.GET(request("owner","&projeto="+gallery+"&pasta="+gallery))]){
   assert.deepEqual((await result.json()).fotos.map(x=>x.nome),["a.jpg","c.jpg","b.jpg"]);
 }
 state={fotos:["a.jpg"],comentarios:{"c.jpg":"Exemplo"}};
 const output=await (await sign.GET(request("owner"))).json();
 assert.equal(output.fotos.find(f=>f.nome==="c.jpg").numero,2);
});
test("publishing succeeds even when email cannot be delivered",async()=>{
 Object.assign(galleryInfo,{prova:true,etapa:"preparando_entrega",cliente_id:folder,download_ativo:false,download_completo:false,download_individual:false});
 const res=await ownerWrite(delivery,"POST",{galeria:gallery,acao:"publicar"});
 const result=await res.json();
 assert.equal(res.status,200);
 assert.equal(result.ok,true);assert.equal(result.etapa,"entrega");
 assert.equal(result.clienteNotificado,false);assert.equal(result.avisoEmail,true);
 assert.ok(galleryInfo.download_ativo&&galleryInfo.download_completo&&galleryInfo.download_individual);
});

test("workspace refresh follows finalization even when photo counts do not change",async()=>{
 const workspace=require("../app/api/projeto/workspace/route.ts");
 const query="&projeto="+folder+"&resumoSelecao=1";
 state={galeria:gallery,fotos:["a.jpg","b.jpg","c.jpg"],comentarios:{"c.jpg":"Ajustar"},finalizada:false};
 const read=async token=>(await (await workspace.GET(request(token,query))).json()).pastas;
 assert.deepEqual(await read("other"),[]);
 const before=await read("owner");
 assert.equal(before[0].selecao.finalizada,false);
 state={...state,finalizada:true};
 const after=await read("owner");
 assert.equal(after[0].selecao.finalizada,true);
 assert.equal(after[0].selecao.fotos.length,3);
 assert.deepEqual(after[0].selecao.comentarios,state.comentarios);
});

test("sizes keep precision for small accounts and ZIP estimates",()=>{
 const {formatSize}=require("../lib/format-size.ts");
 assert.equal(formatSize(119*1024),"119 KB");
 assert.equal(formatSize(3*1024**2),"3 MB");
 assert.equal(formatSize(1024**3),"1 GB");
});

test("hero uses selected cover on Profissional and does not expose it on Grátis",async()=>{
 const original=global.fetch;
 let plano="profissional";
 try{
   global.fetch=async(input,init)=>{
     const path=new URL(input.url||input).pathname;
     if(path==="/rest/v1/perfis")return json([{hero_galeria_ativo:true,hero_foto_capa_ativo:true,cor_hero:"#21253a"}]);
     if(path==="/rest/v1/assinaturas")return json([{plano_codigo:plano,status:"active"}]);
     return original(input,init);
   };
   legacy=[{nome:"first.jpg",bytes:3},{nome:"cover.jpg",bytes:3}];registry=[];
   Object.assign(galleryInfo,{etapa:"prova",prova:true,capa:"cover.jpg",entrega_publicada_em:null});
   const read=async()=>await (await grid.GET(request("guest","&modo=grade"))).json();
   assert.match((await read()).capaUrl,/thumbs\/cover\.jpg/);
   plano="gratis";
   assert.equal((await read()).capaUrl,null);
 }finally{global.fetch=original}
});

test("cover picker follows the active gallery sequence for proofs and final photos",async()=>{
 const workspace=require("../app/api/projeto/workspace/route.ts");
 const previous=global.fetch;
 const original={...galleryInfo};
 try{
   global.fetch=async(input,init)=>{
     const url=new URL(input.url||input);
     if(url.pathname==="/rest/v1/galeria_projetos")return json([{id:folder,user_id:owner}]);
     return previous(input,init);
   };
   files=["1","2","3","4","5","6"].map(n=>n+".jpg");
   legacy=[0,1,2,4,5,3].map(i=>({nome:files[i],bytes:3}));registry=[];
   const finais=files.map(name=>"final-"+name).reverse();
   Object.assign(galleryInfo,{etapa:"prova",prova:true,ordem_fotos:"upload",sequencia_principal:files,sequencia_entrega:finais});
   const read=async()=>{const r=await workspace.GET(request("owner","&projeto="+folder+"&capaPasta="+gallery));assert.equal(r.status,200);return (await r.json()).fotos.map(f=>f.nome)};
   assert.deepEqual(await read(),files);
   galleryInfo.etapa="entrega";
   assert.deepEqual(await read(),finais);
 }finally{global.fetch=previous;Object.assign(galleryInfo,original)}
});

test("dashboard and manager count three published finals instead of six proofs",async()=>{
 const original={...galleryInfo};
 try{
   files=["a.jpg","b.jpg","c.jpg"];
   legacy=Array.from({length:6},(_,i)=>({nome:"proof-"+i+".jpg",bytes:3}));
   registry=[];state={finalizada:true,fotos:legacy.slice(0,3).map(f=>f.nome)};
   Object.assign(galleryInfo,{prova:false,etapa:"entrega",entrega_publicada_em:"2026-10-01"});
   const read=async()=> (await (await covers.GET(request("owner"))).json()).covers[gallery];
   const finals=await read();
   assert.equal(finals.count,3);
   assert.match(finals.url,/\/entrega\/final-/);
   const managed=await (await manager.GET(request("owner","&projeto="+gallery+"&pasta="+gallery))).json();
   assert.equal(managed.total,finals.count);
   galleryInfo.entrega_publicada_em=null;
   state=null;
   assert.equal((await read()).count,6);
   legacy=[];
   assert.equal((await read()).count,0);
 }finally{Object.assign(galleryInfo,original)}
});

test("project totals combine galleries once and never display partial counts",()=>{
 const {resumoFotosProjeto}=require("../app/dashboard/presentation.ts");
 const final={etapa:"entrega",count:3};
 assert.deepEqual(resumoFotosProjeto([final]),{count:3,unit:"fotos finais"});
 assert.deepEqual(resumoFotosProjeto([final,{etapa:"prova",count:2}]),{count:5,unit:"fotos"});
 assert.equal(resumoFotosProjeto([final,{etapa:"prova"}]).count,null);
});

test("public delivery permits individual and ZIP downloads and revokes stale sessions", async()=>{
 const original={...galleryInfo}, previous=global.fetch;
 const {criarTokenProjeto,nomeCookieProjeto}=require("../lib/project-access");
 process.env.GALLERY_SESSION_SECRET="fixture-only";
 let stamp="2026-12-21T10:00:00Z";
 try {
   files=["a.jpg","b.jpg"];registry=[];legacy=[];
   Object.assign(galleryInfo,{projeto_id:folder,prova:false,etapa:"entrega",entrega_publicada_em:stamp,tem_senha:false,
     download_pin_hash:null,download_ativo:true,download_individual:true,download_completo:true});
   global.fetch=async(input,init)=>{
     const path=new URL(input.url||input).pathname;
     if(path==="/rest/v1/galeria_projetos")return json([{watermark_ativo:false}]);
     if(path==="/rest/v1/galeria_foto_metadata")return json([{nome:"final-a.jpg"}]);
     if(path==="/rest/v1/projeto_senhas")return json([{atualizado_em:stamp}]);
     if(path.startsWith("/storage/v1/object/sign/fotos/"))return json({signedURL:"/synthetic/final-a.jpg"});
     return previous(input,init);
   };
   const check=async(cookie,status)=>{
     for(const params of ["arquivo=final-a.jpg","formato=plano"]){
       const req=new NextRequest("https://example.test/api/galeria/download?galeria="+gallery+"&"+params,{headers:{cookie}});
       const response=await download.GET(req);
       const data=await response.json();
       assert.equal(response.status,status,JSON.stringify(data));
       if(status===200)assert.ok(data.url);
     }
   };
   await check("",200);
   galleryInfo.tem_senha=true;
   await check("",401);
   const cookie=nomeCookieProjeto(folder)+"="+criarTokenProjeto(folder,folder+":"+stamp).valor;
   await check(cookie,200);
   stamp="2026-12-21T11:00:00Z";
   await check(cookie,401);
 } finally {global.fetch=previous;Object.assign(galleryInfo,original)}
});

test("ZIP after approved extras uses published finals only and respects revocations", async()=>{
 const original={...galleryInfo},previous=global.fetch;
 const worker=require("../../workers/gallery-zip/index.ts").default;
 try{
   files=["base.jpg","extra.jpg"];
   state={finalizada:true,fotos:files};
   legacy=files.map(nome=>({nome,bytes:3}));
   registry=files.map(file=>({object_key:owner+"/"+gallery+"/entrega/final-"+file,bytes:3}));
   Object.assign(galleryInfo,{projeto_id:null,tem_senha:false,visivel:true,prova:true,etapa:"prova",limite:1,
     download_ativo:true,download_completo:true,download_pin_hash:null,entrega_publicada_em:null});
   const plan=()=>download.GET(request("guest","&formato=plano"));
   assert.equal((await plan()).status,403);
   Object.assign(galleryInfo,{etapa:"entrega",prova:false,entrega_publicada_em:"2026-12-01T00:00:00Z"});
   const {url}=await (await plan()).json();
   assert.ok(url);
   const get=()=>download.GET(new NextRequest("https://example.test"+url));
   for(const [key,value,status] of [["download_completo",false,403],["visivel",false,404],["link_ate","2000-01-01",403],["download_pin_hash","required",401]]){
     const saved=galleryInfo[key];galleryInfo[key]=value;
     assert.equal((await get()).status,status);galleryInfo[key]=saved;
   }
   const res=await get();
   assert.equal(res.status,303);
   const keys=[];
   global.fetch=async(input,init)=>{
     if(new URL(input.url||input).hostname==="example.test")return download.POST(new NextRequest(input,init));
     return previous(input,init);
   };
   const zip=await worker.fetch(new Request(res.headers.get("location")),{
     PREVIEW_ORIGIN:"https://example.test",FOTURA_ZIP_SECRET:process.env.FOTURA_ZIP_SECRET,
     PHOTOS:{async get(key){keys.push(key);return {size:3,body:new Response("abc").body}}}
   });
   assert.equal(zip.status,200);
   await zip.arrayBuffer();
   assert.deepEqual(keys,registry.map(f=>f.object_key));
 }finally{global.fetch=previous;Object.assign(galleryInfo,original);}
});
