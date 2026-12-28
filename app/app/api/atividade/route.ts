import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../lib/supabase-server";
import { uuidValido } from "../../../lib/validation";
import { clientActions } from "../../dashboard/activity-feed";

function reply(body:unknown,status=200) {
  return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
}

export async function GET(req:NextRequest) {
  const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return reply(null,401);
  const db=createServiceClient();
  const {data:{user},error}=await db.auth.getUser(token);
  if (error||!user) return reply(null,401);
  const limit=req.nextUrl.searchParams.get("limit")==="4"?4:200;
  // Selection completion already has a canonical entry in atividade_auditoria.
  const events=await db.from("produto_eventos").select("id,evento,entidade_id,criado_em")
    .eq("user_id",user.id).eq("entidade","galeria").in("evento",Object.keys(clientActions))
    .order("criado_em",{ascending:false}).order("id",{ascending:false}).limit(limit);
  if(events.error) return reply(null,503);
  const ids=[...new Set(events.data.map(e=>e.entidade_id).filter(uuidValido))];
  const titles=new Map<string,string>();
  for(let i=0;i<ids.length;i+=60) {
    const galleries=await db.from("galerias").select("id,titulo").eq("user_id",user.id).in("id",ids.slice(i,i+60));
    if(galleries.error) return reply(null,503);
    for(const g of galleries.data) titles.set(g.id,g.titulo);
  }
  return reply(events.data.filter(e=>titles.has(e.entidade_id)).map(e=>({
    id:"client-"+e.id,acao:e.evento,entidade_id:e.entidade_id,ator:"cliente",
    entidade:["selection_started","gallery_comment_added"].includes(e.evento)?"selecao":"galeria",
    detalhes:{titulo:titles.get(e.entidade_id)},criado_em:e.criado_em
  })));
}
