import { expect, test } from "@playwright/test";
import { gzipSync } from "node:zlib";
import { collectPages, galleryResponse } from "../../lib/large-gallery";
import { galleryZipParts, writeGalleryZip } from "../../lib/gallery-zip";
import { mesclarArquivosSelecionados } from "../../lib/upload-validation";
import { runUploadQueue,progressCounter } from "../../lib/upload-queue";
import { selectionBody, RequestBodyTooLargeError } from "../../lib/selection-body";

for(const n of [500,501,1000,3000,5000]){
  test(n+" originais: seleção, fila, retomada, catálogo, comentários, assinatura e ZIP",async()=>{
    const files=Array.from({length:n},(_,i)=>({name:"IMG_"+i+".jpg",size:3,type:"image/jpeg",lastModified:i}));
    const picked=mesclarArquivosSelecionados([],files.concat(files[0]));
    expect(picked.duplicados).toHaveLength(1);
    expect(picked.arquivos).toHaveLength(n);
    const done=new Set<string>(),failed:typeof files=[];
    const progress=progressCounter(new Map());
    let bytes=0,active=0,max=0,batches=0;
    await runUploadQueue(picked.arquivos,async(f,i)=>{
      max=Math.max(++active,max);
      await Promise.resolve();
      if(i%97===0)failed.push(f);
      else {done.add(f.name);bytes=progress(f.name,f.size)}
      active--;
    },async()=>{batches++});
    expect(max).toBe(3);
    expect(batches).toBe(Math.ceil(n/100));
    await runUploadQueue(failed,async f=>{done.add(f.name);bytes=progress(f.name,f.size)},async()=>{},2);
    expect(bytes).toBe(3*n);
    expect(done.size).toBe(n);
    const names=files.map(f=>f.name);
    const collected=await collectPages<string>(async i=>({data:names.slice(i,i+137),error:null}),x=>x);
    expect(collected).toEqual(names);
    const photos=names.map(nome=>({nome,bytes:3}));
    const response=galleryResponse("fotos",{total:n},collected,async page=>{
      expect(page.length).toBeLessThanOrEqual(200);
      return page;
    },new AbortController().signal);
    expect(await response.json()).toEqual({total:n,fotos:names});
    const state={fotos:names,comentarios:Object.fromEntries(names.map(name=>[name,"Comentário "+name]))};
    const request=new Request("https://example.test",{method:"POST",body:gzipSync(JSON.stringify(state)),headers:{"Content-Type":"application/gzip"}});
    expect(await selectionBody(request)).toEqual(state);
    const parts=galleryZipParts(photos);
    expect(parts.flatMap(p=>photos.slice(p.start,p.end))).toEqual(photos);
    let opened=0,central=0;
    for await(const chunk of writeGalleryZip(photos.map(f=>({name:f.nome,bytes:3,open:async()=>{
      opened++;return new Response("abc").body!;
    }}))))if(chunk.length>=4&&Buffer.from(chunk).readUInt32LE(0)===0x02014b50)central++;
    expect([opened,central]).toEqual([n,n]);
  });
}
test("interrompe respostas incompletas, páginas repetidas e descompressão excessiva",async()=>{
  await expect(collectPages<string>(async()=>({data:["x"],error:null}),x=>x)).rejects.toThrow();
  const r=galleryResponse("fotos",{},Array(501).fill(1),async(page,i)=>{
    if(i)throw Error("falha");return page;
  },new AbortController().signal);
  await expect(r.json()).rejects.toThrow();
  const req=new Request("https://example.test",{method:"POST",headers:{"Content-Type":"application/gzip"},body:gzipSync(Buffer.alloc(17*1024**2))});
  await expect(selectionBody(req)).rejects.toBeInstanceOf(RequestBodyTooLargeError);
});
