import "server-only";
import { createHash } from "node:crypto";
import { projectShareVersion } from "./project-share-version";
import { readSocialCrop, type SocialCrop } from "./project-social-crop";
import { variantePublicaDaGaleria } from "./public-gallery-media-variant";
import { createServiceClient } from "./supabase-server";
import { resolvePublicProjectRef } from "./project-public-ref.server";
import { dataCalendarioExpirada } from "./date-only";
import { caminhoCapaAtual } from "./project-cover-path.server";

export type ProjectSocialPreview = {
  publicRef: string;
  userId: string;
  nome: string;
  descricao: string | null;
  protegido: boolean;
  expirado: boolean;
  capaPath: string | null;
  crop: SocialCrop;
  imageVersion: string;
  shareVersion: string;
};

/**
 * Returns only metadata safe to expose to an anonymous social-media crawler.
 * Never makes signed URLs or private gallery files available for password-
 * protected, expired, or hidden projects.
 */
export async function loadProjectSocialPreview(ref: string): Promise<ProjectSocialPreview | null> {
  if (!/^[a-z0-9-]{1,220}$/i.test(ref)) return null;
  try {
    const resolved = await resolvePublicProjectRef(ref);
    if (!resolved) return null;

    const supabase = createServiceClient();
    const { data: project, error } = await supabase.from("galeria_projetos")
      .select("id,user_id,nome,descricao,tem_senha,link_ate,capa_galeria_id,capa_arquivo,og_capa_autorizada,watermark_ativo,prova,abertura_config")
      .eq("id", resolved.id)
      .maybeSingle();
    if (error || !project) return null;

    const protegido = Boolean(project.tem_senha);
    const expirado = dataCalendarioExpirada(project.link_ate as string | null);
    let capaPath: string | null = null;
    const crop = readSocialCrop(project.abertura_config);

    if (crop.foto && (!protegido || Boolean(project.og_capa_autorizada)) && !expirado) {
      const { pastaId, arquivo } = crop.foto;
      const { data: galeria } = await supabase.from("galerias").select("id,prova,etapa,entrega_publicada_em")
        .eq("id", pastaId).eq("projeto_id", String(project.id)).eq("user_id", String(project.user_id)).eq("visivel", true).maybeSingle();
      if (galeria) {
        const variante = await variantePublicaDaGaleria(supabase, galeria);
        if (!(project.watermark_ativo && (project.prova || galeria.prova) && variante === "principal")) {
          capaPath = `${project.user_id}/${pastaId}${variante === "entrega" ? "/entrega" : ""}/thumbs/${arquivo}`;
        }
      }
    } else if ((!protegido || Boolean(project.og_capa_autorizada)) && !expirado && project.capa_galeria_id && project.capa_arquivo) {
      const arquivo = String(project.capa_arquivo);
      // Disallow directory traversal / arbitrary storage objects.
      const arquivoSeguro = arquivo.length <= 255 &&
        !/[\\/\x00-\x1f]/.test(arquivo) && !arquivo.includes("..");
      if (arquivoSeguro) {
        const { data: galeria } = await supabase.from("galerias").select("id,prova,etapa,entrega_publicada_em")
          .eq("id", String(project.capa_galeria_id))
          .eq("projeto_id", String(project.id))
          .eq("visivel", true)
          .maybeSingle();
        if (galeria && !(project.watermark_ativo && galeria.prova && galeria.etapa !== "entrega" && !galeria.entrega_publicada_em)) {
          capaPath = await caminhoCapaAtual(
            supabase, String(project.user_id), String(project.capa_galeria_id), arquivo
          );
        }
      }
    }

    const shareVersion = projectShareVersion(project);
    return {
      shareVersion,
      publicRef: resolved.publicRef,
      userId: String(project.user_id),
      nome: String(project.nome || "Projeto"),
      descricao: !protegido && !expirado ? (project.descricao as string | null) : null,
      protegido,
      expirado,
      capaPath,
      crop,
      imageVersion: createHash("sha256").update(JSON.stringify([capaPath, crop, shareVersion])).digest("hex").slice(0, 16),
    };
  } catch {
    // A failed metadata lookup must not break access to the client-side gallery.
    return null;
  }
}
