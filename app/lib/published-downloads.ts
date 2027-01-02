import { isDelivered } from "./delivery-state";
// Only direct edits to the corresponding switches may change published folders.
// Project defaults (including older clients' full snapshots) are not user intent.
type Options = {
  downloadIndividual?: boolean;
  downloadCompleto?: boolean;
  editarIndividual?: boolean;
  editarZip?: boolean;
};
type Patch = { download_ativo?: boolean; download_individual?: boolean; download_completo?: boolean };
type Write = { values: Patch; other?: "download_individual" | "download_completo"; enabled?: boolean };

export function publishedWrites(body: Options): Write[] {
  const individual = body.editarIndividual === true ? body.downloadIndividual : undefined;
  const zip = body.editarZip === true ? body.downloadCompleto : undefined;
  if (typeof individual === "boolean" && typeof zip === "boolean") {
    return [{values:{download_ativo:individual || zip, download_individual:individual, download_completo:zip}}];
  }
  if (typeof individual !== "boolean" && typeof zip !== "boolean") return [];
  const field = typeof individual === "boolean" ? "download_individual" : "download_completo";
  const other = field === "download_individual" ? "download_completo" : "download_individual";
  if (individual || zip) return [{values:{[field]:true, download_ativo:true}}];
  // Evaluate the sibling permission on each folder, not on the aggregated project.
  return [
    {values:{[field]:false}, other, enabled:true},
    {values:{[field]:false, download_ativo:false}, other, enabled:false},
  ];
}

export function publicationDownloads(publishedAt: string | null, stage: string) {
  return !isDelivered({ etapa: stage, entrega_publicada_em: publishedAt })
    ? {download_ativo:true, download_individual:true, download_completo:true}
    : {};
}
