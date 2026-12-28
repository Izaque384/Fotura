// Local synthetic R2, no network. Run from app/ with node tests/zip-worker-volume.cjs.
// Set ZIP_VOLUME_PATH to also generate a 4+ GiB archive for independent inspection.
const assert=require("node:assert/strict");
const ts=require("typescript"),fs=require("node:fs"),{once}=require("node:events");
require.extensions[".ts"]=(m,path)=>m._compile(ts.transpileModule(fs.readFileSync(path,"utf8"),{
 compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
}).outputText,path);
const {issueZipTicket,manifestProof}=require("../lib/gallery-zip-ticket.ts");
const worker=require("../../workers/gallery-zip/index.ts").default;
async function run(count,output){
 const secret="demo".repeat(10);
 const grant={gallery:"g",owner:"u",variant:"entrega",name:"test.zip",version:"v",part:null};
 const ticket=issueZipTicket(grant,secret);
 const size=output?4194304:256;
 const files=Array.from({length:count},(_,i)=>({name:i+".jpg",bytes:size,key:"u/g/entrega/"+i+".jpg"}));
 let reads=0,metadata=0;
 global.fetch=async(url,init)=>{
   assert.equal(url.href,"https://preview.invalid/api/galeria/download");
   assert.equal(init.headers["x-zip-proof"],manifestProof(ticket,secret,Number(init.headers["x-zip-started"])));
   const payload=JSON.stringify({name:grant.name,files});
   metadata+=Buffer.byteLength(payload);
   return new Response(payload);
 };
 const env={PREVIEW_ORIGIN:"https://preview.invalid",FOTURA_ZIP_SECRET:secret,PHOTOS:{
   get:async key=>{
    assert.equal(key,files[reads].key);
    const data=Buffer.alloc(Math.min(size,65536),reads++%251);
    let left=size;
    return {size,body:new ReadableStream({pull(c){if(!left)return c.close();c.enqueue(data);left-=data.length;}})};
   }
 }};
 const request=value=>new Request("https://worker.invalid/zip?ticket="+value);
 assert.equal((await worker.fetch(request(ticket+"x"),env)).status,403);
 assert.equal((await worker.fetch(request(issueZipTicket(grant,secret,0)),env)).status,403);
 assert.equal((await worker.fetch(request(ticket+"&parte=2"),env)).status,403);
 assert.equal(reads,0);
 const start=process.cpuUsage();
 const res=await worker.fetch(request(ticket),env);
 assert.equal(res.status,200);
 const out=output&&fs.createWriteStream(output,{flags:"wx"});
 let total=0;
 for await(const chunk of res.body){
  total+=chunk.length;
  if(out&&!out.write(chunk))await once(out,"drain");
 }
 if(out){out.end();await once(out,"finish");}
 assert.equal(reads,count);
 assert.ok(total>size*count);
 const cpu=process.cpuUsage(start);
 console.log({count,total,metadata,cpuMs:(cpu.user+cpu.system)/1000});
 reads=0;
 const canceled=await worker.fetch(request(ticket),env);
 await canceled.body.cancel();
 assert.equal(reads,1);
 env.PHOTOS.get=async()=>null;
 assert.equal((await worker.fetch(request(ticket),env)).status,503);
}
(async()=>{for(const n of [1,178,637,1025])await run(n,n===1025&&process.env.ZIP_VOLUME_PATH)})();
