import { publicProjectRef } from "./project-links";
import { versionProjectShareUrl } from "./project-share-url";

function escape(value: string) {
  return value.replace(/[&<>'"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]!));
}

export function projectInvite(p: {id:string;slug:string|null;nome:string;tem_senha:boolean}, version:string,
  profile:{nome_estudio?:string|null;logo_url?:string|null}|null, origin:string) {
  const studio=profile?.nome_estudio?.trim()||"Fotura";
  const path=profile?.logo_url?.trim();
  const logo=path?.startsWith("/api/marca/")?origin+path:path;
  const url=versionProjectShareUrl(origin+"/p/"+publicProjectRef(p.slug,p.id),version);
  const credit=origin+"/?origem=galeria&utm_source=galeria";
  const note=p.tem_senha?"Este projeto é protegido. O fotógrafo vai enviar a senha separadamente.":"";
  const subject=(studio+" convidou você para ver as fotos de "+p.nome).replace(/[\r\n]/g," ");
  const text=[studio,p.nome,note,"Ver minhas fotos — "+url,"Feito com Fotura — "+credit].filter(Boolean).join("\n\n");
  const html=`<div lang="pt-BR" style="max-width:540px;margin:auto;text-align:center;padding:32px 16px;font:16px/1.6 Arial,sans-serif;color:#24283e">
    ${logo && /^https:\/\//i.test(logo)?`<img src="${escape(logo)}" alt="" width="96" style="max-width:96px;height:auto">`:""}
    <h1 style="font-size:26px">${escape(studio)}</h1>
    <p>Você recebeu um convite para ver as fotos de</p>
    <h2 style="font-size:20px">${escape(p.nome)}</h2>
    ${note?`<p>${note}</p>`:""}
    <a href="${escape(url)}" style="display:inline-block;background:#514780;color:white;padding:12px 22px;border-radius:10px;text-decoration:none">Ver minhas fotos</a>
    <p style="margin-top:36px"><a href="${escape(credit)}" style="font-size:12px;color:#6b6e84">Feito com Fotura</a></p>
  </div>`;
  return {subject,text,html};
}
