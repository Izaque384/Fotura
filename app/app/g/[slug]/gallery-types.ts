export type Foto={
  url:string;
  thumb:string;
  nome:string;
  largura?:number;
  altura?:number;
  bytes?:number;
  thumbBytes?:number;
  mimeType?:string|null;
};

export type Perfil={heroAtivo?:boolean;heroEstilo?:import("../../../lib/gallery-hero").GalleryHeroStyle;nome:string|null;logo:string|null;cor:string|null};
export type Selecao={fotos:string[];finalizada:boolean;comentarios:Record<string,string>};

export type Meta={
  pix?:{id:string;status:string;valor_total_centavos:number;qtd_extras:number;pix_codigo:string;expira_em:string}|null;
  revisaoSequencia?:number;
  titulo:string;capa:string|null;prova:boolean;limite:number;prazo:string|null;linkAte:string|null;
  temSenha:boolean;desbloqueada:boolean;linkExpirado:boolean;vendaExtrasAtiva:boolean;extrasIndisponiveis?:boolean;
  precoFotoExtraCentavos:number|null;etapa:string;entregaPublicadaEm:string|null;
  downloadAtivo:boolean;downloadIndividual:boolean;downloadCompleto:boolean;
  downloadTamanho:"original"|"web";downloadPinNecessario:boolean;watermarkAtivo:boolean;
  watermarkTexto:string|null;watermarkOpacidade:number;assistenteAtivo:boolean;publicRef?:string;
};

export type ProjectClientContext={
  appearance?:import("../../../lib/gallery-appearance").Appearance;
  evento?:import("../../../lib/project-event").ProjectEvent|null;heroEstilo?:import("../../../lib/gallery-hero").GalleryHeroStyle|null;
  id:string;nome:string;descricao:string|null;capaUrl:string|null;capaPreservada?:boolean;studioName:string|null;
  heroColor:string;publicUrl:string;pastas:Array<{id:string;titulo:string}>;
  pastaAtivaId:string;singleGallery?:boolean;onFolderChange:(id:string)=>void;
};

export type GallerySignedPayload={
  revisaoSequencia?:number;
  fotos:Foto[];
  capaUrl:string|null;capaPreservada?:boolean;
  etapa?:string;
  modo?:string;
  watermarkProtected?:boolean;
  entregaPublicadaEm?:string|null;
};
