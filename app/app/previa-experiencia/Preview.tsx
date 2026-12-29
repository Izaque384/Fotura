"use client";
import { useState } from "react";
import { GaleriaClienteView } from "../g/[slug]/page";
import type { Meta } from "../g/[slug]/gallery-types";
import { defaults } from "../../lib/gallery-appearance";
import { GalleryDesigner } from "../components/GalleryDesigner";
import { PortfolioEditor } from "../components/PortfolioEditor";
import { Portfolio } from "../components/Portfolio";
import s from "./preview.module.css";

const title = "Marina & Rafael",
  studio = "Studio Aurora",
  cover = "/hero/casamento-por-do-sol.webp";
const event = { tipo: "Casamento", data: "2026-09-12" };
const images = [
  "1647900748342-7631ef9c9429",
  "1519741497674-611481863552",
  "1764593823886-6cd9af7f8a5c",
  "1777312379304-e958accc0fa9",
  "1511285560929-80b456fea0bc",
  "1780291116326-36096428e499",
]
  .map(
    (id) =>
      "https://images.unsplash.com/photo-" +
      id +
      "?auto=format&fit=crop&w=1500&q=88",
  )
  .concat(cover);
const photos = images.map((url, i) => ({
  nome: "demo-" + i + ".jpg",
  url,
  thumb: url,
  largura: 1500,
  altura: i === 3 || i === 5 ? 2250 : 1000,
}));
const meta: Meta = {
  titulo: title,
  capa: null,
  prova: true,
  limite: 0,
  prazo: null,
  linkAte: null,
  temSenha: false,
  desbloqueada: true,
  linkExpirado: false,
  vendaExtrasAtiva: false,
  precoFotoExtraCentavos: null,
  etapa: "selecao",
  entregaPublicadaEm: null,
  downloadAtivo: false,
  downloadIndividual: false,
  downloadCompleto: false,
  downloadTamanho: "original",
  downloadPinNecessario: false,
  watermarkAtivo: false,
  watermarkTexto: null,
  watermarkOpacidade: 22,
  assistenteAtivo: false,
};
const works = [
  { key: "a".repeat(32), title, image: cover },
  { key: "b".repeat(32), title: "A primeira dança", image: images[2] },
  { key: "c".repeat(32), title: "Detalhes de primavera", image: images[0] },
];
const profile = {
  name: studio,
  bio: "Fotografamos o encontro de duas famílias, o silêncio antes da cerimônia e a festa depois do sim. Somos um estúdio de fotografia em São Paulo.",
  specialties: "Casamentos e retratos",
  instagram: "studioaurora",
  facebook: "",
  whatsapp: "5511999999999",
  slug: "studio-aurora",
  published: false,
  works: works.map((w) => w.key),
};
export default function Preview() {
  const [tab, select] = useState(0),
    [layout, change] = useState(defaults);
  function show(t: number) {
    select(t);
    window.scrollTo(0, 0);
  }
  return (
    <div data-no-i18n="">
      <nav className={s.nav} aria-label="Prévia Fotura">
        <b>Fotura · Prévia</b>
        {["Galeria", "Personalizar", "Portfólio"].map((label, i) => (
          <button
            aria-pressed={tab === i || (i === 2 && tab === 3)}
            key={label}
            onClick={() => show(i)}
          >
            {label}
          </button>
        ))}
      </nav>
      {tab === 0 && (
        <GaleriaClienteView
          routeRefOverride="demo-aurora"
          sample={{ photos, meta }}
          projectContext={{
            id: "demo",
            nome: title,
            descricao: null,
            evento: event,
            capaUrl: cover,
            heroColor: "#282035",
            studioName: studio,
            heroEstilo: "premium",
            appearance: layout,
            publicUrl: "/previa-experiencia",
            pastas: [],
            singleGallery: true,
            pastaAtivaId: "demo-aurora",
            onFolderChange: () => {},
          }}
        />
      )}
      {tab === 1 && (
        <div className={s.settings}>
          <GalleryDesigner design crop
            value={layout}
            title={title}
            change={change}
            photos={images}
            studio={studio}
            cover={cover}
            event={event}
          />
          <button className={s.apply} onClick={() => show(0)}>
            Ver na galeria
          </button>
        </div>
      )}
      {tab === 2 && (
        <>
          <div className={s.info}>
            Exemplo com contatos desativados
            <button onClick={() => show(3)}>Editar exemplo</button>
          </div>
          <Portfolio profile={profile} works={works} preview />
        </>
      )}
      {tab === 3 && (
        <div className={s.settings}>
          <PortfolioEditor sample={{ profile, works }} />
        </div>
      )}
    </div>
  );
}
