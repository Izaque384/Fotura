import type { NextRequest } from "next/server";
import type { createServiceClient } from "./supabase-server";
import { nomeCookieGaleria, temAcessoGaleria } from "./gallery-access";
import { nomeCookieProjeto, temAcessoProjeto } from "./project-access";

type Database = ReturnType<typeof createServiceClient>;

// Read the version before checking a password, so a concurrent rotation
// cannot turn an old password into a session for the new one.
export async function accessVersion(db: Database, project: string | null, gallery?: string) {
  const { data, error } = project
    ? await db.from("projeto_senhas").select("atualizado_em").eq("projeto", project).maybeSingle()
    : await db.from("senhas").select("atualizado_em").eq("galeria", gallery!).maybeSingle();
  if (error || !data?.atualizado_em) return null;
  return (project || gallery) + ":" + data.atualizado_em;
}

export async function gallerySession(req: NextRequest, db: Database, id: string, project: string | null) {
  if (!req.cookies.has(nomeCookieGaleria(id)) && !(project && req.cookies.has(nomeCookieProjeto(project)))) return false;
  const version = await accessVersion(db, project, id);
  return Boolean(version && (temAcessoGaleria(req, id, version) ||
    (project && temAcessoProjeto(req, project, version))));
}
