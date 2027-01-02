type GalleryState = {
  etapa?: unknown;
  prova?: unknown;
  entrega_publicada_em?: unknown;
  entregaPublicadaEm?: unknown;
};

// Direct deliveries may have no timestamp. A recorded publication survives
// stale project snapshots that overwrite either the stage or the proof flag.
export function isDelivered(g: GalleryState) {
  return g.etapa === "entrega" || Boolean(g.entrega_publicada_em || g.entregaPublicadaEm);
}

export function isProof(g: GalleryState) {
  return Boolean(g.prova) && !isDelivered(g);
}

export function galleryStage(g: GalleryState) {
  return isDelivered(g) ? "entrega" : String(g.etapa || (g.prova ? "prova" : "entrega"));
}
