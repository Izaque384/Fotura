export const dynamic = "force-static";
export async function GET(){
 const ids=["1511285560929-80b456fea0bc","1780291116326-36096428e499","1519741497674-611481863552","1777312379304-e958accc0fa9","1764593823886-6cd9af7f8a5c","1647900748342-7631ef9c9429","1760080903525-d3608e3bbe2d","1769898548207-ec7bb38a7cb8","1773243086564-a444f7d8a61b","1517841905240-472988babdf9","1515934751635-c81c6bc9a2d8","1524504388940-b1c1722653e1"];
 const results=await Promise.all(ids.map(async id=>{
   const url="https://images.unsplash.com/photo-"+id+"?w=800&q=82&fit=max";
   try{
    const r=await fetch(url,{signal:AbortSignal.timeout(8000)});
    if(!r.ok||!r.headers.get("content-type")?.startsWith("image/"))return null;
    const data=Buffer.from(await r.arrayBuffer());
    return data.length>2000 ? "data:image/jpeg;base64,"+data.toString("base64"):null;
   }catch{return null}
 }));
 console.log("MOSAICO_VERIFICADO", results.filter(Boolean).length);
 return Response.json(results.filter(Boolean))
}