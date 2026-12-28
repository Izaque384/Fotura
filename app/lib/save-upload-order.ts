export async function salvarOrdemEnvio(pasta:string,variante:"principal"|"entrega",fotos:string[],token:()=>Promise<string>){
 if(!fotos.length)return true;
 try{
  for(let i=0;i<2;i++){
   const r=await fetch("/api/projeto/fotos",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await token()},body:JSON.stringify({acao:"lote",pasta,variante,fotos})});
   if(r.status!==409)return r.ok;
  }
 }catch{}
 return false;
}
