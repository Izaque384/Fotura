import { createHmac, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";

type Grant = {
  gallery:string; owner:string; variant:"principal"|"entrega";
  version:string; part:number|null; name:string;
};
export type ZipManifest = {
  name:string;
  files:{name:string;bytes:number|null;key:string;legacy?:string}[];
};
function mac(secret:string, payload:string) {
  if (!secret || secret.length < 32) throw new Error("ZIP indisponível");
  return createHmac("sha256",secret).update(payload).digest("base64url");
}
function equal(a:string,b:string){
  const x=Buffer.from(a),y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
export function issueZipTicket(grant:Grant,secret:string,now=Date.now()){
  const data=Buffer.from(JSON.stringify({...grant,expires:now+90_000})).toString("base64url");
  return data+"."+mac(secret,"zip-v1:"+data);
}
export function verifyZipTicket(ticket:string,secret:string,now=Date.now()):Grant{
  const [data,signature,extra]=ticket.split(".");
  if(!data||!signature||extra!==undefined||!equal(signature,mac(secret,"zip-v1:"+data)))throw Error("Acesso inválido");
  const grant=JSON.parse(Buffer.from(data,"base64url").toString());
  if(!Number.isSafeInteger(grant.expires)||grant.expires<=now)throw Error("Autorização expirada");
  return grant;
}
// The bearer link alone must never grant access to the storage manifest.
export function manifestProof(ticket:string,secret:string,started:number){
  return mac(secret,"manifest-v1:"+started+":"+ticket);
}
export function checkManifestProof(proof:string,ticket:string,secret:string,started:number){
  return Number.isSafeInteger(started) && Math.abs(Date.now()-started)<3600000 && equal(proof,manifestProof(ticket,secret,started));
}
