// STORE (no recompression), UTF-8 names and ZIP64 directory support.
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";

export const ZIP_MAX_ENTRY_BYTES = 512 * 1024 * 1024;
const ZIP32_LIMIT = 0xffffffff;
const ZIP16_LIMIT = 0xffff;
export type ZipPhoto = { nome: string; bytes: number | null };
export function galleryZipBytes(photos: ZipPhoto[]): number | null {
  let total=0;
  for(const photo of photos){
    if(!Number.isSafeInteger(photo.bytes)||Number(photo.bytes)<=0)return null;
    total+=Number(photo.bytes);
    if(!Number.isSafeInteger(total))return null;
  }
  return total;
}
export function galleryZipVersion(gallery: string, variant: string, photos: ZipPhoto[]) {
  return createHash("sha256").update(JSON.stringify(["single-zip-v2",gallery,variant,photos.map(p=>[p.nome,p.bytes])])).digest("hex").slice(0,32);
}
const CRC_TABLE = Uint32Array.from({length:256},(_,i)=>{
  let c=i;for(let j=0;j<8;j++) c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);return c>>>0;
});
function updateCrc(crc:number, bytes:Uint8Array) {
  for(let i=0;i<bytes.length;i++) crc=(CRC_TABLE[(crc^bytes[i])&255]^(crc>>>8))>>>0;
  return crc;
}

export function safeZipName(name:string){
  // Reject directory traversal, absolute paths, Windows drives and control chars.
  if (!name || name==="." || name===".." || /[\\/: \x00-\x1f\x7f]/.test(name.replaceAll(" ","")) || /^[. ]+$/.test(name))
    throw new Error("Nome de fotografia inválido para ZIP.");
  return Buffer.from(name,"utf8");
}
type ZipEntry = {name:string; bytes?:number|null; open:()=>Promise<ReadableStream<Uint8Array>>};

export async function* writeGalleryZip(entries: ZipEntry[], signal?:AbortSignal): AsyncGenerator<Uint8Array> {
  if(!entries.length)throw new Error("Galeria vazia.");
  const names=entries.map(e=>safeZipName(e.name));
  if(new Set(entries.map(e=>e.name)).size!==entries.length)throw new Error("Nomes repetidos.");
  let offset=0;
  const central:Buffer[]=[];
  const check=()=>{if(signal?.aborted)throw new Error("Transferência interrompida.");};
  for(let i=0;i<entries.length;i++){
    check();
    const e=entries[i], name=names[i], start=offset;
    const stream=await e.open();
    const reader=stream.getReader();
    const abort=()=>{void reader.cancel().catch(()=>{});};
    signal?.addEventListener("abort",abort,{once:true});
    let crc=0xffffffff,size=0;
    try {
      check();
      const local=Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);
      local.writeUInt16LE(0x0808,6);local.writeUInt16LE(33,12); // 1980-01-01
      local.writeUInt16LE(name.length,26);
      offset+=local.length+name.length;yield local;yield name;
      for(;;){
        check();
        const {done,value}=await reader.read();check();if(done)break;
        if(!value?.length)continue;
        size+=value.length;
        if(size>ZIP_MAX_ENTRY_BYTES)throw new Error("Fotografia excede o limite de segurança.");
        crc=updateCrc(crc,value);offset+=value.length;yield value;
      }
      if(!size||(e.bytes!=null&&e.bytes>0&&size!==e.bytes))throw new Error("Arquivo vazio, incompleto ou indisponível.");
    } finally {
      signal?.removeEventListener("abort",abort);
      await reader.cancel().catch(()=>{});reader.releaseLock();
    }
    crc=(crc^0xffffffff)>>>0;
    const descriptor=Buffer.alloc(16);
    descriptor.writeUInt32LE(0x08074b50,0);descriptor.writeUInt32LE(crc,4);
    descriptor.writeUInt32LE(size,8);descriptor.writeUInt32LE(size,12);
    offset+=descriptor.length;yield descriptor;
    const largeOffset=start>=ZIP32_LIMIT;
    const extra=largeOffset?Buffer.alloc(12):Buffer.alloc(0);
    if(largeOffset){extra.writeUInt16LE(1,0);extra.writeUInt16LE(8,2);extra.writeBigUInt64LE(BigInt(start),4);}
    const header=Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50,0);header.writeUInt16LE(largeOffset?45:20,4);header.writeUInt16LE(largeOffset?45:20,6);
    header.writeUInt16LE(0x0808,8);header.writeUInt16LE(33,14);
    header.writeUInt32LE(crc,16);header.writeUInt32LE(size,20);header.writeUInt32LE(size,24);
    header.writeUInt16LE(name.length,28);header.writeUInt16LE(extra.length,30);header.writeUInt32LE(largeOffset?ZIP32_LIMIT:start,42);
    central.push(header,name,extra);
  }
  const start=offset;
  for(const chunk of central){check();offset+=chunk.length;yield chunk;}
  yield* galleryZipEnd(entries.length,start,offset-start);
}

/** ZIP64 footer only when the standard central directory fields overflow. */
export function* galleryZipEnd(count:number,start:number,size:number):Generator<Buffer>{
  if(count>=ZIP16_LIMIT||start>=ZIP32_LIMIT||size>=ZIP32_LIMIT){
    const z64=Buffer.alloc(56);z64.writeUInt32LE(0x06064b50,0);z64.writeBigUInt64LE(BigInt(44),4);
    z64.writeUInt16LE(45,12);z64.writeUInt16LE(45,14);
    z64.writeBigUInt64LE(BigInt(count),24);z64.writeBigUInt64LE(BigInt(count),32);
    z64.writeBigUInt64LE(BigInt(size),40);z64.writeBigUInt64LE(BigInt(start),48);yield z64;
    const locator=Buffer.alloc(20);locator.writeUInt32LE(0x07064b50,0);
    locator.writeBigUInt64LE(BigInt(start+size),8);locator.writeUInt32LE(1,16);yield locator;
  }
  const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);
  end.writeUInt16LE(Math.min(count,ZIP16_LIMIT),8);end.writeUInt16LE(Math.min(count,ZIP16_LIMIT),10);
  end.writeUInt32LE(Math.min(size,ZIP32_LIMIT),12);end.writeUInt32LE(Math.min(start,ZIP32_LIMIT),16);yield end;
}

// Optional recovery path for slow links. Every part is a complete ZIP of
// original files. Unknown legacy sizes receive the per-file upload budget.
export function galleryZipParts(photos:ZipPhoto[]){
  const parts:Array<{start:number;end:number}>=[];
  let start=0,bytes=0;
  for(let i=0;i<photos.length;i++){
    const size=Number(photos[i].bytes)||50*1024**2;
    if(i>start && (bytes+size>256*1024**2||i-start>=200)){
      parts.push({start,end:i});
      start=i;bytes=0;
    }
    bytes+=size;
  }
  if(start<photos.length)parts.push({start,end:photos.length});
  return parts;
}
