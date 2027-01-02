import { isDelivered } from "./delivery-state";

export function emptyGalleryMessage(gallery: {
  etapa: string;
  entregaPublicadaEm?: string | null;
}, finalized: boolean) {
  if (isDelivered(gallery)) {
    return "A entrega foi publicada, mas não há fotos disponíveis. Entre em contato com o fotógrafo para conferir a entrega.";
  }
  if (finalized || gallery.etapa === "selecao_finalizada" || gallery.etapa === "preparando_entrega") {
    return "As fotos finais ainda não foram publicadas. Volte a este link quando o fotógrafo liberar a entrega.";
  }
  return "Ainda não há fotos para escolher. Volte a este link quando o fotógrafo adicionar as fotos da seleção.";
}
