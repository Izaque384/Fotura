"use client";

import { useState } from "react";
import type { Locale } from "../../lib/i18n";
import { ArrowRightIcon, CheckIcon, DownloadIcon } from "./FoturaIcons";

const copy = {
  pt: {
    kicker:"Recursos do Fotura", title:"Cada detalhe,", emphasis:"do seu jeito.",
    intro:"Personalize a experiência dos seus clientes, proteja seu trabalho e acompanhe cada etapa da entrega.",
    cover:["Capa personalizada","A primeira impressão leva a sua marca."],
    mark:["Marca-d’água","Proteja suas provas antes da entrega."],
    sales:["Venda de fotos extras","Defina o preço e receba via PIX direto na sua conta."],
    picks:["Seleção de favoritas","Veja as escolhas e os comentários do cliente em cada foto."],
    brand:["Identidade visual","Combine as cores e a tipografia da galeria com o seu estúdio."],
    delivery:["Alta resolução","Entregue os originais, um a um ou em um único ZIP."],
    open:"Ver galeria", toggle:"Mostrar marca-d’água", extra:"2 fotos extras", favorites:"Favoritas",
    comment:"Essa vai para o álbum!", photo:"Foto", colors:["Creme","Azul-marinho","Verde"], color:"Cor", font:"Fonte",
    one:"Foto original", all:"Galeria completa", example:"Exemplo", payment:"PIX direto",
  },
  en: {
    kicker:"Fotura features",title:"Every detail,",emphasis:"your way.",
    intro:"Personalize your client experience, protect your work and follow every step of delivery.",
    cover:["Custom cover","Make your brand part of the first impression."],
    mark:["Watermark","Protect your proofs before delivery."],
    sales:["Extra photos","See which additional photos your client wants to keep."],
    picks:["Favorites","See your client’s choices and comments on each photo."],
    brand:["Studio branding","Match the colors and typography of your gallery to your studio."],
    delivery:["High resolution","Deliver originals individually or in a single ZIP file."],
    open:"View gallery",toggle:"Show watermark",extra:"2 extra photos",favorites:"Favorites",
    comment:"This one’s going in the album!",photo:"Photo",colors:["Cream","Navy","Green"],color:"Color",font:"Font",
    one:"Original photo",all:"Full gallery",example:"Example",payment:"Additional selection",
  },
  es: {
    kicker:"Funciones de Fotura",title:"Cada detalle,",emphasis:"a tu manera.",
    intro:"Personaliza la experiencia de tus clientes, protege tu trabajo y sigue cada etapa de la entrega.",
    cover:["Portada personalizada","Tu marca desde el primer instante."],
    mark:["Marca de agua","Protege tus pruebas antes de la entrega."],
    sales:["Fotos extra","Descubre qué fotos adicionales quiere conservar tu cliente."],
    picks:["Selección de favoritas","Consulta las elecciones y los comentarios de tu cliente en cada foto."],
    brand:["Identidad visual","Combina los colores y la tipografía de la galería con tu estudio."],
    delivery:["Alta resolución","Entrega los originales por separado o en un único ZIP."],
    open:"Ver galería",toggle:"Mostrar marca de agua",extra:"2 fotos extra",favorites:"Favoritas",
    comment:"¡Esta va al álbum!",photo:"Foto",colors:["Crema","Azul marino","Verde"],color:"Color",font:"Fuente",
    one:"Foto original",all:"Galería completa",example:"Ejemplo",payment:"Selección adicional",
  },
} as const;

const wedding="/hero/casamento-por-do-sol.webp";
const pictures=[
  "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1600&q=88",
  wedding,
  "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1600&q=88",
];
function Photo({src}:{src:string}){
  return <img loading="lazy" decoding="async" src={src} alt="" onError={e=>{
    if(!e.currentTarget.src.endsWith(wedding)) e.currentTarget.src=wedding;
  }}/>;
}

function Label({text,plan}:{plan:string;text:readonly [string,string]}){
  return <div className="lf-label"><small>{plan}</small><h3>{text[0]}</h3><p>{text[1]}</p></div>;
}

export default function LandingFeatures({locale}:{locale:Locale}){
  const t=copy[locale];
  const [basic,paid,cover,brand]={
    pt:["Todos os planos","A partir do Essencial","Essencial · Foto de fundo no Profissional ou superior","Cores em todos os planos · Fonte a partir do Essencial"],
    en:["All plans","From Essential","Essential · Background photo from Professional","Colors on all plans · Fonts from Essential"],
    es:["Todos los planes","Desde Esencial","Esencial · Foto de fondo desde Profesional","Colores en todos los planes · Fuente desde Esencial"],
  }[locale];
  const [mark,setMark]=useState(true);
  const [favorites,setFavorites]=useState([true,false,true]);
  const [color,setColor]=useState(0);
  const [font,setFont]=useState(0);
  return <section id="fluxo" className="lp2-demo" aria-labelledby="lf-title">
    <div className="lp2-shell">
      <div className="lp2-section-head">
        <div><div className="lp2-kicker">{t.kicker}</div>
          <h2 id="lf-title">{t.title}{" "}<em>{t.emphasis}</em></h2>
        </div>
        <p>{t.intro}</p>
      </div>
      <div className="lf-grid">
        <article className="lf-cover">
          <div className="lf-art">
            <Photo src={pictures[2]}/>
            <div className="lf-cover-copy"><small>AURORA STUDIO</small>
              <strong>Marina &amp; Pedro</strong><span>{t.open} <ArrowRightIcon size={14}/></span>
            </div>
          </div>
          <Label plan={cover} text={t.cover}/>
        </article>
        <article>
          <div className="lf-art lf-water">
            <Photo src={wedding}/>
            <div className="lf-stamp" aria-hidden="true" data-visible={mark}>
              {Array.from({length:24},(_,i)=><span key={i}>AURORA STUDIO</span>)}
            </div>
            <button type="button" role="switch" aria-checked={mark} onClick={()=>setMark(!mark)}>
              {t.toggle}<i aria-hidden="true"/>
            </button>
          </div>
          <Label plan={{pt:"Texto em todos os planos · Logo a partir do Essencial",en:"Text on all plans · Logo from Essential",es:"Texto en todos los planes · Logo desde Esencial"}[locale]} text={t.mark}/>
        </article>
        <article>
          <div className="lf-art lf-sale">
            <div className="lf-receipt">
              <div><small>{t.example}</small><span><CheckIcon size={13}/>{t.payment}</span></div>
              <div><div className="lf-stack"><Photo src={pictures[0]}/><Photo src={pictures[1]}/></div>
                <div>{t.extra}{locale==="pt" && <strong>R$ 40,00</strong>}</div>
              </div>
            </div>
          </div>
          <Label plan={paid} text={t.sales}/>
        </article>
        <article>
          <div className="lf-art lf-picks">
            <div>{pictures.map((src,i)=><button key={src} type="button" aria-label={t.photo+" 0"+(i+1)}
              aria-pressed={favorites[i]} onClick={()=>setFavorites(list=>list.map((v,n)=>i===n?!v:v))}>
              <Photo src={src}/>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3 12C-3 4 7-1 12 6c5-7 15-2 9 6Z"/></svg>
            </button>)}</div>
            <div><span>“{t.comment}”</span><b aria-live="polite">{t.favorites} · {favorites.filter(Boolean).length}</b></div>
          </div>
          <Label plan={basic} text={t.picks}/>
        </article>
        <article>
          <div className="lf-art lf-brand" data-color={color} data-font={font}>
            <small>AURORA STUDIO</small><strong>Marina &amp; Pedro</strong>
            <div className="lf-tools">
              <div role="group" aria-label={t.color}>{t.colors.map((name,i)=>
                <button key={name} type="button" title={name} aria-label={name} aria-pressed={color===i}
                  data-color={i} onClick={()=>setColor(i)}><i/></button>)}</div>
              <div role="group" aria-label={t.font}>{["Georgia","Sora"].map((name,i)=>
                <button key={name} type="button" title={name} aria-label={name} aria-pressed={font===i}
                  data-font={i} onClick={()=>setFont(i)}>Aa</button>)}</div>
            </div>
          </div>
          <Label plan={brand} text={t.brand}/>
        </article>
        <article>
          <div className="lf-art lf-download">
            <Photo src={pictures[0]}/>
            <div>{[t.one,t.all].map((label,i)=><span key={label}><DownloadIcon size={17}/>{label}<b>{i?"ZIP":"JPG"}</b></span>)}</div>
          </div>
          <Label plan={basic} text={t.delivery}/>
        </article>
      </div>
    </div>
  </section>;
}
