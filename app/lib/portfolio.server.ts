import "server-only";
import { createHash } from "node:crypto";
import { createServiceClient } from "./supabase-server";
import { readSocialCrop } from "./project-social-crop";
import { projectShareVersion } from "./project-share-version";
import { publicProjectRef } from "./project-links";
import { dataCalendarioExpirada } from "./date-only";
import { studioData, validSlug, validation } from "./portfolio";
export async function eligible(owner: string, ids?: string[]) {
  const db = createServiceClient();
  const query = db
    .from("galeria_projetos")
    .select(
      "id,nome,slug,tem_senha,link_ate,capa_galeria_id,capa_arquivo,abertura_config,galerias!projeto_id(id,user_id,visivel,tem_senha,etapa,entrega_publicada_em,link_ate)",
    )
    .eq("user_id", owner)
    .order("criado_em", { ascending: false });
  const { data, error } = await (ids ? query.in("id", ids) : query);
  if (error) throw new Error("Falha ao carregar trabalhos");
  return (data || []).flatMap((p) => {
    const crop = readSocialCrop(p.abertura_config);
    const folder = p.galerias.find(
      (g) => g.id === (crop.foto?.pastaId ?? p.capa_galeria_id),
    );
    if (
      p.tem_senha ||
      dataCalendarioExpirada(p.link_ate) ||
      !folder?.visivel ||
      folder.user_id !== owner ||
      folder.tem_senha ||
      dataCalendarioExpirada(folder.link_ate) ||
      folder.etapa !== "entrega" ||
      (!crop.foto && !p.capa_arquivo)
    )
      return [];
    const revision = projectShareVersion(p);
    const key = createHash("sha256")
      .update(
        JSON.stringify([
          owner,
          p.id,
          revision,
          p.nome,
          folder.entrega_publicada_em,
        ]),
      )
      .digest("hex")
      .slice(0, 32);
    return [
      {
        id: String(p.id),
        key,
        title: String(p.nome),
        revision,
        ref: publicProjectRef(p.slug, p.id),
      },
    ];
  });
}
export async function published(slug: string) {
  if (!validSlug(slug)) return null;
  const db = createServiceClient();
  const { data, error } = await db
    .from("perfis")
    .select("id,configs")
    .eq("configs->portfolio->>slug", slug)
    .eq("configs->portfolio->>published", "true")
    .maybeSingle();
  if (error || !data) return null;
  const profile = studioData(data.configs?.portfolio);
  if (!profile.published || profile.slug !== slug || validation(profile))
    return null;
  const ids = data.configs.portfolio.projectIds;
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 12 ||
    !ids.every((id) => typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id))
  )
    return null;
  const allowed = await eligible(data.id, ids);
  const list = profile.works.flatMap((key) =>
    allowed.filter((f) => f.key === key),
  );
  if (!list.length) return null;
  return {
    owner: data.id,
    profile: { ...profile, works: list.map((f) => f.key) },
    list,
  };
}
