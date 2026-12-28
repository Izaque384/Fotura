// Page by rows actually returned. PostgREST may cap a range below its requested size.
export async function collectPages<T>(
  read:(offset:number, end:number)=>PromiseLike<{data:T[]|null;error:unknown}>,
  key:(row:T)=>string,
) {
  const rows:T[]=[];
  const seen=new Set<string>();
  for(;;){
    const {data,error}=await read(rows.length,rows.length+499);
    if(error)throw error;
    if(!data)throw new Error("Resposta de catálogo inválida.");
    if(!data.length)return rows;
    for(const row of data){
      const id=key(row);
      if(seen.has(id))throw new Error("Catálogo alterado durante a leitura.");
      seen.add(id);
      rows.push(row);
    }
  }
}

// Preserve the JSON wire format. Only sign the next page when the consumer is
// ready. A failed page aborts the response rather than returning partial JSON.
export function galleryResponse<T>(
  field:"fotos"|"selecionadas", meta:object, rows:readonly T[],
  resolve:(page:T[],start:number)=>Promise<unknown[]>, signal:AbortSignal,
){
  const encoder=new TextEncoder();
  let offset=0,started=false,hasItems=false;
  return new Response(new ReadableStream<Uint8Array>({
    async pull(controller){
      signal.throwIfAborted();
      if(!started){
        started=true;
        const header=JSON.stringify(meta).slice(0,-1);
        controller.enqueue(encoder.encode(header+(header==="{"?"":",")+JSON.stringify(field)+":["));
        return;
      }
      if(offset===rows.length){
        controller.enqueue(encoder.encode("]}"));
        controller.close();
        return;
      }
      const page=rows.slice(offset,offset+200);
      const result=await resolve(page,offset);
      signal.throwIfAborted();
      offset+=page.length;
      if(result.length){
        controller.enqueue(encoder.encode((hasItems?",":"")+JSON.stringify(result).slice(1,-1)));
        hasItems=true;
      }
    }
  }),{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private"}});
}
