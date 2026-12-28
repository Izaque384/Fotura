import { writeGalleryZip, safeZipName, ZIP_MAX_ENTRY_BYTES } from "../../app/lib/gallery-zip";
import { verifyZipTicket, manifestProof, type ZipManifest } from "../../app/lib/gallery-zip-ticket";

type Env={
  PHOTOS:{get(key:string):Promise<{body:ReadableStream<Uint8Array>;size:number}|null>};
  FOTURA_ZIP_SECRET:string;
  PREVIEW_ORIGIN:string;
  PREVIEW_BYPASS?:string;
};
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex"};
function unavailable(status:number){
  return new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Download indisponível | Fotura</title><main><h1>Não foi possível baixar o ZIP.</h1><p>Volte à galeria e solicite o download novamente. Para galerias grandes, tente baixar em partes.</p><button type="button">Voltar à galeria</button></main><script>document.querySelector('button').onclick=()=>history.back()</script></html>`,{status,headers:{...headers,"Content-Type":"text/html; charset=utf-8"}});
}
export default {
  async fetch(request:Request,env:Env):Promise<Response>{
    const url=new URL(request.url);
    if(request.method!=="GET"||url.pathname!=="/zip")return unavailable(404);
    const ticket=url.searchParams.get("ticket")??"";
    const started=Date.now();
    let grant;
    try{
      if(url.searchParams.size!==1||ticket.length>2048)throw Error();
      grant=verifyZipTicket(ticket,env.FOTURA_ZIP_SECRET,started);
    }catch{return unavailable(403);}
    const abort=new AbortController();
    const cancel=()=>abort.abort();
    if(request.signal.aborted)return unavailable(499);
    request.signal.addEventListener("abort",cancel,{once:true});
    const release=()=>request.signal.removeEventListener("abort",cancel);
    try {
      const origin=new URL(env.PREVIEW_ORIGIN);
      if(origin.protocol!=="https:")throw Error();
      const manifest=async()=>{
        const response=await fetch(new URL("/api/galeria/download",origin),{
          method:"POST",redirect:"manual",signal:abort.signal,
          headers:{"x-zip-ticket":ticket,"x-zip-started":String(started),
            "x-zip-proof":manifestProof(ticket,env.FOTURA_ZIP_SECRET,started),
            ...(env.PREVIEW_BYPASS?{"x-vercel-protection-bypass":env.PREVIEW_BYPASS}:{})}
        });
        if(!response.ok)throw Error();
        return await response.json() as ZipManifest;
      };
      const {files,name}=await manifest();
      let current=files;
      const prefix=grant.owner+"/"+grant.gallery+(grant.variant==="entrega"?"/entrega/":"/");
      if(name!==grant.name||!Array.isArray(files)||!files.length)throw Error();
      const iterator=writeGalleryZip(files.map((f,index)=>{
        safeZipName(f.name);
        if(f.key!==prefix+f.name)throw Error();
        return {name:f.name,bytes:f.bytes,open:async()=>{
          if(f.legacy){
            // Renew legacy signatures once if a slow download outlives them.
            for(let attempt=0;attempt<2;attempt++){
              const fresh=current[index];
              if(!fresh?.legacy||fresh.key!==f.key)throw Error();
              const source=new URL(fresh.legacy);
              if(source.protocol!=="https:"||!source.hostname.endsWith(".supabase.co"))throw Error();
              const res=await fetch(source,{signal:abort.signal,redirect:"manual"});
              if(res.ok&&res.body)return res.body;
              await res.body?.cancel();
              if(attempt||![400,401,403].includes(res.status))throw Error();
              current=(await manifest()).files;
            }
            throw Error();
          }
          const object=await env.PHOTOS.get(f.key);
          if(!object)throw Error();
          if(abort.signal.aborted||!object.size||object.size>ZIP_MAX_ENTRY_BYTES||
             (f.bytes!==null&&f.bytes>0&&object.size!==f.bytes)){
            await object.body.cancel();throw Error();
          }
          return object.body;
        }};
      }),abort.signal);
      // Open the first object before committing attachment headers.
      const first=await iterator.next();
      if(first.done)throw Error();
      const body=new ReadableStream<Uint8Array>({
        start(controller){controller.enqueue(first.value);},
        async pull(controller){
          try{
            const chunk=await iterator.next();
            if(chunk.done){release();controller.close();}
            else controller.enqueue(chunk.value);
          }catch{
            release();cancel();controller.error(Error("Download interrompido. Solicite o ZIP novamente."));
          }
        },
        async cancel(){cancel();release();await iterator.return(undefined);}
      });
      return new Response(body,{headers:{...headers,"Content-Type":"application/zip",
        "Content-Disposition":'attachment; filename="'+name+'"'}});
    }catch{cancel();release();return unavailable(503);}
  }
};
