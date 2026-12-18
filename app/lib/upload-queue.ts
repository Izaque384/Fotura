// File objects are descriptors. Decode only the active workers' thumbnails.
export async function runUploadQueue<T>(
  files: readonly T[], upload: (file:T,index:number)=>Promise<void>,
  checkpoint: ()=>Promise<void>, workers=3,
) {
  const windowSize = 100;
  for (let start=0; start<files.length; start+=windowSize) {
    const end=Math.min(files.length,start+windowSize);
    let cursor=start;
    async function worker(){
      while(cursor<end){
        const index=cursor++;
        await upload(files[index],index);
      }
    }
    await Promise.all(Array.from({length:Math.min(workers,end-start)},worker));
    await checkpoint();
  }
}

export function progressCounter(bytes:Map<string,number>){
  let sum=0;
  return (key:string,n:number)=>{
    sum+=n-(bytes.get(key)??0);
    bytes.set(key,n);
    return sum;
  };
}

export async function waitForNetwork(){
  if(typeof navigator==="undefined"||navigator.onLine!==false)return;
  await new Promise<void>(resolve=>{
    const resume=()=>{clearTimeout(timer);window.removeEventListener("online",resume);resolve()};
    const timer=setTimeout(resume,30000);
    window.addEventListener("online",resume,{once:true});
  });
  if(navigator.onLine===false)throw new Error("Sem conexão. Tente novamente.");
}
