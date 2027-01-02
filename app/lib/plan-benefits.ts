import { PLANOS_FOTURA, type PlanoCodigo } from "./billing-plans";
import type { Locale } from "./i18n";

export const publicPlans = ["gratis","essencial","profissional","studio"] as const;
type PublicPlan = typeof publicPlans[number];
export const planAccess = (code: PlanoCodigo) => {
  const plan = PLANOS_FOTURA[code];
  const studio = code === "studio" || code === "legacy";
  return {
    mark: true, logoMark: plan.recursos.heroEstudio, intro: plan.recursos.heroEstudio,
    design: plan.recursos.heroEstudio, cover: plan.recursos.heroFotoGaleria,
    video: studio, portfolio: studio, email: plan.recursos.envioEmail,
    pix: ["essencial","profissional","studio","legacy"].includes(code)
  };
};

export function catalog(locale:Locale) {
  const l=(pt:string,en:string,es:string)=>locale==="en"?en:locale==="es"?es:pt;
  const features = {
    unlimited:l("Projetos, galerias e clientes ilimitados","Unlimited projects, galleries and clients","Proyectos, galerías y clientes ilimitados"),
    grid:l("Colunas e espaçamento da grade","Grid columns and spacing","Columnas y espaciado"),
    compare:l("Comparação e limite de escolhas","Compare photos and set selection limits","Comparación y límite de selección"),
    push:l("Notificações push","Push notifications","Notificaciones push"),
    share:l("Compartilhamento por link e WhatsApp","Link and WhatsApp sharing","Enlace y WhatsApp"),
    choices:l("Seleção de favoritas e comentários","Favorites and comments","Favoritas y comentarios"),
    secure:l("Senha e validade do link","Password and link expiry","Contraseña y vencimiento del enlace"),
    logo:l("Logo e cores do estúdio","Studio logo and colors","Logo y colores del estudio"),
    download:l("Download dos originais por foto ou ZIP","Download originals individually or by ZIP","Descarga de originales por foto o ZIP"),
    mark:l("Marca d’água simples","Simple watermark","Marca de agua sencilla"),
    logoMark:l("Marca d’água com logo do estúdio","Studio logo watermark","Marca de agua con logo del estudio"),
    intro:l("Abertura cinematográfica com fotos","Cinematic photo intro","Apertura cinematográfica con fotos"),
    design:l("Capa com fonte, altura e alinhamento personalizados","Cover font, height and alignment","Fuente, altura y alineación de portada"),
    email:l("Convites e avisos de entrega por e-mail","Invitations and delivery emails","Invitaciones y avisos de entrega por correo"),
    pix:l("Venda de fotos extras via PIX direto","Extra photos paid directly via PIX (Brazil)","Fotos extra por PIX directo (Brasil)"),
    cover:l("Foto do projeto no fundo da capa","Project photo as cover background","Foto del proyecto como fondo de portada"),
    crop:l("Enquadramento e escurecimento da foto","Cover framing and shading","Encuadre y oscurecimiento de la foto"),
    video:l("Abertura cinematográfica com vídeo","Cinematic video intro","Apertura cinematográfica con vídeo"),
    portfolio:l("Portfólio público","Public portfolio","Portafolio público"),
  };
  const intro = {
    gratis:l("Para suas primeiras entregas.","For your first deliveries.","Para tus primeras entregas."),
    essencial:l("Para vender extras e personalizar a entrega.","For extra sales and custom delivery.","Para vender extras y personalizar la entrega."),
    profissional:l("Para quem fotografa toda semana.","For weekly shoots.","Para sesiones semanales."),
    studio:l("Para estúdios com alto volume de trabalhos.","For high-volume studios.","Para estudios con mucho trabajo."),
  };
  function benefits(code:PublicPlan) {
    const a=planAccess(code);
    return {...a,unlimited:true,grid:true,share:true,compare:true,push:PLANOS_FOTURA[code].recursos.notificacoesPush,crop:a.cover,choices:true,secure:true,logo:true,download:true};
  }
  const keys=Object.keys(features) as (keyof typeof features)[];
  function highlights(code:PublicPlan) {
    const prev=publicPlans[publicPlans.indexOf(code)-1];
    const items=keys.filter(k=>!["unlimited","grid","compare","push"].includes(k) && (k!=="pix" || locale==="pt") && benefits(code)[k] && (!prev || !benefits(prev)[k]))
      .map(k=>features[k]);
    if(prev)items.unshift(l("Tudo do plano ","Everything in ","Todo lo de ")+({
      gratis:l("Grátis","Free","Gratis"),essencial:l("Essencial","Essential","Esencial"),
      profissional:l("Profissional","Professional","Profesional"),studio:"Studio"
    })[prev]);
    return items;
  }
  return {l,features,keys,benefits,highlights,intro};
}
