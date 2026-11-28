import { expect, test } from "@playwright/test";
import { planGalleryZip, writeGalleryZip, galleryZipVersion, ZIP_TARGET_BYTES, ZIP_MAX_FILES } from "../../lib/gallery-zip";

test("volumes preservam a ordem e a totalidade dos originais",()=>{
 const fotos=Array.from({length:178},(_,i)=>({nome:"IMG_"+i+".jpg",bytes:8*1024*1024}));
 const parts=planGalleryZip(fotos);
 expect(parts.flatMap(p=>p.photos)).toEqual(fotos);
 expect(parts.every(p=>p.photos.length<=ZIP_MAX_FILES&&p.bytes!<=ZIP_TARGET_BYTES)).toBeTruthy();
 expect(planGalleryZip([{nome:"a.jpg",bytes:null},{nome:"b.jpg",bytes:1}])).toHaveLength(2);
 expect(galleryZipVersion("g","principal",fotos)).not.toBe(galleryZipVersion("g","entrega",fotos));
});
test("ZIP STORE inclui bytes originais, nomes UTF-8, CRC e diretório central válido",async()=>{
 const a=Buffer.from("123456789"),b=Buffer.from([0,1,2,255]);
 const original=[{name:"foto.jpg",data:a},{name:"Álbum 2.jpg",data:b}];
 const chunks:Buffer[]=[];
 for await(const chunk of writeGalleryZip(original.map(f=>({name:f.name,open:async()=>new ReadableStream({start(c){c.enqueue(f.data.subarray(0,2));c.enqueue(f.data.subarray(2));c.close()}})}))))chunks.push(Buffer.from(chunk));
 const zip=Buffer.concat(chunks),end=zip.length-22;
 expect(zip.readUInt32LE(end)).toBe(0x06054b50);
 expect(zip.readUInt16LE(end+10)).toBe(2);
 let offset=zip.readUInt32LE(end+16);
 for(let i=0;i<original.length;i++){
  expect(zip.readUInt32LE(offset)).toBe(0x02014b50);
  const size=zip.readUInt32LE(offset+24),nameLen=zip.readUInt16LE(offset+28),local=zip.readUInt32LE(offset+42);
  const start=local+30+zip.readUInt16LE(local+26);
  expect(zip.subarray(start,start+size)).toEqual(original[i].data);
  expect(zip.subarray(offset+46,offset+46+nameLen).toString("utf8")).toBe(original[i].name);
  if(i===0)expect(zip.readUInt32LE(offset+16)).toBe(0xcbf43926);
  offset+=46+nameLen;
 }
});
test("não gera ZIP aparentemente válido se uma foto falhar",async()=>{
 const chunks:Buffer[]=[];
 await expect((async()=>{for await(const chunk of writeGalleryZip([{name:"foto.jpg",open:async()=>{throw new Error("Falha")}}]))chunks.push(Buffer.from(chunk));})()).rejects.toThrow("Falha");
 expect(chunks).toHaveLength(0);
});
test("download em lote usa um link nativo após PIN, inclusive em WebKit móvel",async({page})=>{
 const id="00000000-0000-4000-8000-000000000077";
 const image="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>');
 let allowed=false,individual=0,downloads=0;
 await page.route("**/api/galeria/publica**",r=>r.fulfill({json:{galeria:{titulo:"Entrega ZIP",prova:false,etapa:"entrega",downloadAtivo:true,downloadIndividual:true,downloadCompleto:true,downloadPinNecessario:true,desbloqueada:true,assistenteAtivo:false},perfil:{nome:"Estúdio",logo:null,cor:"#222222"},selecao:null}}));
 await page.route("**/api/fotos/signed**",r=>r.fulfill({json:{fotos:[{nome:"a.jpg",url:image,thumb:image},{nome:"b.jpg",url:image,thumb:image}],capaUrl:null}}));
 await page.route("**/api/galeria/download-pin",r=>{allowed=true;return r.fulfill({json:{ok:true}})});
 await page.route("**/api/galeria/download?**",async r=>{
   const url=new URL(r.request().url()),format=url.searchParams.get("formato");
   if(format==="plano")return r.fulfill(allowed?{json:{total:2,volumes:[{numero:1,quantidade:2,bytes:10,nome:"fotura.zip",url:"/api/galeria/download?galeria="+id+"&formato=zip&parte=1"}]}}:{status:401,json:{pinNecessario:true}});
   if(format==="zip"){downloads++;return r.fulfill({status:200,headers:{"Content-Disposition":"attachment; filename=fotura.zip","Content-Type":"application/zip"},body:Buffer.from("PK-test")});}
   individual++;return r.fulfill({status:500});
 });
 await page.goto("/g/"+id);
 await page.getByLabel("Mais opções").click();
 await page.getByRole("button",{name:"Baixar todas"}).click();
 await expect(page.getByRole("heading",{name:"PIN para download"})).toBeVisible();
 await page.getByPlaceholder("PIN").fill("4827");
 await page.getByRole("button",{name:"Liberar download"}).click();
 const link=page.getByRole("link",{name:/Baixar ZIP/});
 await expect(link).toBeVisible();
 const pending=page.waitForEvent("download");await link.click();const download=await pending;
 expect(download.suggestedFilename()).toBe("fotura.zip");
 expect(downloads).toBe(1);expect(individual).toBe(0);
});
test("requisição ZIP inválida não inicia transferência",async({request})=>{
 const r=await request.get("/api/galeria/download?galeria=invalid&formato=zip&parte=1");
 expect(r.status()).toBe(400);
});
