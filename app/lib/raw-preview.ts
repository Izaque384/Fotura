export function allowsRawProof(gallery:{prova:boolean|null; etapa:string|null}) {
  return gallery.prova===true && gallery.etapa==="prova";
}

// Local picker only. The server and final delivery still accept images only.
export const rawExtensions = [".cr2",".cr3",".nef",".arw",".dng",".raf",".rw2",".orf",".pef",".nrw"];
export const isRaw = (name:string) => rawExtensions.some(ext=>name.toLowerCase().endsWith(ext));

function previewName(name:string) {
  // Escape characters that R2's filename sanitizer would replace.
  const escaped = Array.from(new TextEncoder().encode(name), byte => {
    const char=String.fromCharCode(byte);
    return /[a-z0-9.-]/i.test(char)?char:"_"+byte.toString(16).padStart(2,"0");
  }).join("");
  if(escaped.length+8>150) throw Error("Nome RAW muito longo. Encurte o nome do arquivo.");
  return "ftproof-"+escaped+".jpg";
}

export function rawName(key:string) {
  const match=key.match(/^(?:(?:[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}|\d{13}-\d+-[a-z0-9]+)-)?ftproof-([a-z0-9._-]+)\.jpg$/i);
  if(!match)return null;
  try {
    const name=decodeURIComponent(match[1].replaceAll("_","%"));
    return isRaw(name)&&!/[\/\\\x00-\x1f]/.test(name)?name:null;
  } catch {return null}
}

// Scan bounded windows, including previews near the end of a RAW container.
async function candidates(file:File) {
  const offsets:number[]=[];
  const step=4*1024*1024;
  for(let start=0;start<file.size;start+=step){
    const bytes=new Uint8Array(await file.slice(start,start+step+2).arrayBuffer());
    for(let i=bytes.indexOf(255);i>=0&&i<step;i=bytes.indexOf(255,i+1)){
      if(bytes[i+1]===216&&bytes[i+2]===255){
        offsets.push(start+i);
        if(offsets.length>128)throw Error("Estrutura RAW incompatível.");
      }
    }
  }
  return offsets;
}

// Skip length-delimited metadata (which can itself contain an EXIF thumbnail).
function jpegInfo(bytes:Uint8Array) {
  let w=0,h=0;
  for(let i=2;i<bytes.length;){
    if(bytes[i++]!==255)return;
    while(bytes[i]===255)i++;
    const tag=bytes[i++];
    if(tag===217)return w&&h?{w,h,length:i}:undefined;
    const length=bytes[i]*256+bytes[i+1];
    if(!(length>=2))return;
    if(tag===192||tag===193||tag===194){
      h=bytes[i+3]*256+bytes[i+4];
      w=bytes[i+5]*256+bytes[i+6];
    }
    i+=length;
    if(tag===218){
      while(i<bytes.length){
        i=bytes.indexOf(255,i);
        if(i<0)return;
        const next=bytes[i+1];
        if(next!==0&&!(next>=208&&next<=215))break;
        i+=2;
      }
    }
  }
}

export async function rawPreview(file:File) {
  const name=previewName(file.name);
  const options=[];
  for(const start of await candidates(file)){
    const info=jpegInfo(new Uint8Array(await file.slice(start,start+32*1024*1024).arrayBuffer()));
    if(info&&Math.max(info.w,info.h)>=1024&&info.w*info.h<=80000000)
      options.push({...info,start});
  }
  for(const {start,length,w,h} of options.sort((a,b)=>b.w*b.h-a.w*a.h)){
    const ratio=Math.min(1,2560/Math.max(w,h));
    const resize=ratio<1?(w>h?{resizeWidth:2560}:{resizeHeight:2560}):{};
    const image=await createImageBitmap(file.slice(start,start+length,"image/jpeg"),resize).catch(()=>null);
    if(!image)continue;
    const canvas=document.createElement("canvas");
    try{
      canvas.width=image.width;
      canvas.height=image.height;
      const ctx=canvas.getContext("2d");
      if(!ctx)throw Error("Memória insuficiente para preparar a prévia.");
      ctx.drawImage(image,0,0);
      // Only freshly encoded pixels enter the queue, never container bytes or EXIF.
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",0.92));
      if(blob)return new File([blob],name,{type:"image/jpeg",lastModified:file.lastModified});
    }finally{image.close();canvas.width=canvas.height=0}
  }
  throw Error("Sem prévia JPEG compatível de pelo menos 1024 px. Exporte esta foto em JPG.");
}
