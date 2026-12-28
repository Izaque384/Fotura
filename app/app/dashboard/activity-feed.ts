import type { createClient } from "../../lib/supabase-client";
import { visibleActivity } from "./presentation";

export const clientActions: Record<string,string> = {
  public_gallery_view: "Cliente abriu a galeria",
  selection_started: "Cliente iniciou a seleção",
  gallery_comment_added: "Cliente comentou uma foto",
  gallery_download_single: "Cliente solicitou uma foto",
  gallery_download_all: "Cliente solicitou o download da galeria",
  gallery_assist_opened: "Cliente abriu o guia",
};

export type Activity = {
  id: number|string;
  acao: string;
  entidade: string;
  entidade_id: string | null;
  ator: "fotografo" | "cliente" | "sistema";
  detalhes: { titulo?: string; nome?: string; campos?: string[]; fotos?: number } | null;
  criado_em: string;
};

export function mergeActivity(audit: Activity[], clients: Activity[], limit:number) {
  return [...audit,...clients].filter(visibleActivity)
    .sort((a,b)=>Date.parse(b.criado_em)-Date.parse(a.criado_em))
    .slice(0,limit);
}

export async function activityFeed(db:ReturnType<typeof createClient>, limit:4|200) {
  const {data:{session}}=await db.auth.getSession();
  if (!session) throw Error("Sessão expirada");
  const [audit,clients]=await Promise.all([
    db.from("atividade_auditoria").select("id,acao,entidade,entidade_id,ator,detalhes,criado_em")
      .eq("user_id",session.user.id).order("criado_em",{ascending:false}).order("id",{ascending:false}).limit(limit+2),
    fetch("/api/atividade?limit="+limit,{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"})
      .then(async r=>r.ok ? await r.json() as Activity[] : null).catch(()=>null)
  ]);
  if (audit.error && !clients) throw Error("Histórico indisponível");
  return {items:mergeActivity(audit.data??[],clients??[],limit),partial:!!audit.error||!clients};
}
