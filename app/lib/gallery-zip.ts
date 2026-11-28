// STORE (no recompression), UTF-8 names, data descriptors, and bounded ZIP32
// volumes. Only one object stream and its current chunk are held in memory.
import { createHash } from "node:crypto";

export const ZIP_TARGET_BYTES = 96 * 1024 * 1024;
export const ZIP_MAX_BYTES = 512 * 1024 * 1024;
export const ZIP_MAX_FILES = 40;
export type ZipPhoto = { nome: string; bytes: number | null };
export type ZipVolume = { photos: ZipPhoto[]; bytes: number | null };

export function planGalleryZip(photos: ZipPhoto[]) {
  const volumes: ZipVolume[] = [];
  let current: ZipVolume = { photos: [], bytes: 0 };
  const flush = () => { if(current.photos.length) volumes.push(current); current = {photos:[],bytes:0}; };
  for (const photo of photos) {
    const known = Number.isSafeInteger(photo.bytes) && Number(photo.bytes) > 0;
    const bytes = known ? Number(photo.bytes) : null;
    if (bytes === null || bytes > ZIP_TARGET_BYTES) {
      flush(); volumes.push({photos:[photo],bytes}); continue;
    }
    if (current.photos.length >= ZIP_MAX_FILES || (current.bytes ?? 0)+bytes > ZIP_TARGET_BYTES) flush();
    current.photos.push(photo); current.bytes = (current.bytes ?? 0)+bytes;
  }
  flush();
  return volumes;
}

export function galleryZipVersion(gallery: string, variant: string, photos: ZipPhoto[]) {
  return createHash("sha256").update(JSON.stringify([gallery,variant,photos.map(p=>[p.nome,p.bytes])])).digest("hex").slice(0,32);
}
const CRC_TABLE = Uint32Array.from({length:256},(_,i)=>{
  let c=i;for(let j=0;j<8;j++) c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);return c>>>0;
});
function updateCrc(crc:number, bytes:Uint8Array) {
  for(const byte of bytes) crc=(CRC_TABLE[(crc^byte)&255]^(crc>>>8))>>>0;
  return crc;
}

export function safeZipName(name:string){
  // Reject directory traversal, absolute paths, Windows drives and control chars.
  if (!name || name==="." || name===".." || /[\\/: \x00-\x1f\x7f]/.test(name.replaceAll(" ","")) || /^[. ]+$/.test(name))
    throw new Error("Nome de fotografia inválido para ZIP.");
  return Buffer.from(name,"utf8");
}
type ZipEntry = {name:string; open:()=>Promise<ReadableStream<Uint8Array>>};

export async function* writeGalleryZip(entries: ZipEntry[], signal?:AbortSignal): AsyncGenerator<Uint8Array> {
  if(!entries.length||entries.length>ZIP_MAX_FILES)throw new Error("Volume inválido.");
  const names=entries.map(e=>safeZipName(e.name));
  if(new Set(entries.map(e=>e.name)).size!==entries.length)throw new Error("Nomes repetidos.");
  let offset=0, payload=0;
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
        size+=value.length;payload+=value.length;
        if(payload>ZIP_MAX_BYTES)throw new Error("Volume excede o limite de segurança.");
        crc=updateCrc(crc,value);offset+=value.length;yield value;
      }
      if(!size)throw new Error("Arquivo vazio ou indisponível.");
    } finally {
      signal?.removeEventListener("abort",abort);
      await reader.cancel().catch(()=>{});reader.releaseLock();
    }
    crc=(crc^0xffffffff)>>>0;
    const descriptor=Buffer.alloc(16);
    descriptor.writeUInt32LE(0x08074b50,0);descriptor.writeUInt32LE(crc,4);
    descriptor.writeUInt32LE(size,8);descriptor.writeUInt32LE(size,12);
    offset+=descriptor.length;yield descriptor;
    const header=Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50,0);header.writeUInt16LE(20,4);header.writeUInt16LE(20,6);
    header.writeUInt16LE(0x0808,8);header.writeUInt16LE(33,14);
    header.writeUInt32LE(crc,16);header.writeUInt32LE(size,20);header.writeUInt32LE(size,24);
    header.writeUInt16LE(name.length,28);header.writeUInt32LE(start,42);
    central.push(header,name);
  }
  const start=offset;
  for(const chunk of central){check();offset+=chunk.length;yield chunk;}
  const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);
  end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(offset-start,12);end.writeUInt32LE(start,16);yield end;
}
