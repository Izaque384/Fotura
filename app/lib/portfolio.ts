export type StudioPage = {
  slug: string;
  name: string;
  bio: string;
  specialties: string;
  instagram: string;
  facebook: string;
  whatsapp: string;
  published: boolean;
  works: string[];
};
export type Work = { key: string; title: string; image: string };
export const blankStudio: StudioPage = {
  slug: "",
  name: "",
  bio: "",
  specialties: "",
  instagram: "",
  facebook: "",
  whatsapp: "",
  works: [],
  published: false,
};
export function studioData(raw: unknown): StudioPage {
  const value = (raw || {}) as Record<string, unknown>;
  function field(name: string, n: number) {
    const a = value[name];
    return typeof a === "string" ? a.trim().slice(0, n) : "";
  }
  return {
    slug: field("slug", 48).toLowerCase(),
    name: field("name", 80),
    bio: field("bio", 450),
    specialties: field("specialties", 130),
    instagram: field("instagram", 40).replace(/^@/, ""),
    facebook: field("facebook", 60),
    whatsapp: field("whatsapp", 24).replace(/[ ()+-]/g, ""),
    published: value.published === true,
    works: Array.isArray(value.works)
      ? [
          ...new Set(
            value.works.filter(
              (k): k is string =>
                typeof k === "string" && /^[a-f0-9]{32}$/.test(k),
            ),
          ),
        ].slice(0, 12)
      : [],
  };
}
export const validSlug = (slug: string) =>
  /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(slug);
export function validation(p: StudioPage) {
  if (!validSlug(p.slug))
    return "Use de 3 a 48 letras minúsculas, números ou hífens no endereço.";
  if (!p.name) return "Informe o nome público do estúdio.";
  if (p.whatsapp && !/^[1-9]\d{9,14}$/.test(p.whatsapp))
    return "Informe o WhatsApp com código do país e DDD.";
  if (
    ![p.instagram, p.facebook].every(
      (v) => !v || /^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(v),
    )
  )
    return "Use apenas o nome do perfil nas redes sociais.";
  if (!p.works.length) return "Escolha pelo menos um trabalho autorizado.";
  return "";
}
