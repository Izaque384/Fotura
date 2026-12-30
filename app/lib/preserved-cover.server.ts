import "server-only";
import type { createServiceClient } from "./supabase-server";

export async function preservedCover(db:ReturnType<typeof createServiceClient>, project:string, owner:string) {
  const { data,error }=await db.rpc("preserved_project_cover",{pid:project,uid:owner}).maybeSingle<{gallery_id:string;filename:string}>();
  if (error) throw new Error("Não foi possível verificar a capa preservada.");
  return data;
}
