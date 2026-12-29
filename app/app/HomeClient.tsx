"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "../lib/supabase-client";
import { registrarEventoProduto, utmAtual } from "../lib/product-analytics";
import "./landing-editorial.css";
import LanguageSwitcher from "./components/LanguageSwitcher";
import LandingCinematicShowcase from "./components/LandingCinematicShowcase";
import LandingHeroVideo from "./components/LandingHeroVideo";
import { useI18n } from "./components/I18nProvider";
import { withLocalePath } from "../lib/i18n";
import { approvedMonthlyPrice, formatPricingAmount, type PricingCurrency } from "../lib/pricing-markets";
import { subscriptionPath } from "../lib/landing-plan";
import { PLANOS_FOTURA, type PlanoCodigo } from "../lib/billing-plans";

const codigosPlanos=["gratis","essencial","profissional","studio"] as const satisfies readonly PlanoCodigo[];
const extrasPlano:Record<(typeof codigosPlanos)[number],string[]>={
  gratis:["Crie projetos, galerias e cadastre clientes sem limite de quantidade","Seleção de fotos, comentários e proteção por senha","Marca d’água opcional nas provas","Download dos originais na entrega, por foto ou em ZIP","Seu logo e suas cores na galeria e na prévia do link no WhatsApp"],
  essencial:["Tudo o que está no plano Grátis","Capa de abertura com nome, logo e cores do estúdio","Uma apresentação mais personalizada para seus clientes"],
  profissional:["Tudo do Essencial","Escolha entre três estilos de capa de abertura","Use uma foto do projeto como fundo da capa"],
  studio:["Tudo do Profissional","Mais espaço para guardar e entregar fotografias","Ideal para quem gerencia muitos trabalhos"],
};
const planos=codigosPlanos.map(codigo=>{
  const plano=PLANOS_FOTURA[codigo];
  return{
    codigo,
    nome:plano.nome,
    destaque:codigo==="profissional",
    uploadMensalGb:plano.limites.uploadMensalGb,
    envioEmail:plano.recursos.envioEmail,
    itens:[`${plano.limites.armazenamentoGb} GB para guardar suas fotos`,...extrasPlano[codigo]],
  };
});

const fotosGaleria = [
  { url: "https://images.unsplash.com/photo-1780291116326-36096428e499?auto=format&fit=crop&w=1400&q=88" },
  { url: "https://images.unsplash.com/photo-1777312379304-e958accc0fa9?auto=format&fit=crop&w=1400&q=88" },
  { url: "https://images.unsplash.com/photo-1764593823886-6cd9af7f8a5c?auto=format&fit=crop&w=1400&q=88" },
  { url: "https://images.unsplash.com/photo-1647900748342-7631ef9c9429?auto=format&fit=crop&w=1400&q=88" },
  { url: "https://images.unsplash.com/photo-1760080903525-d3608e3bbe2d?auto=format&fit=crop&w=1400&q=88" },
  { url: "https://images.unsplash.com/photo-1769898548207-ec7bb38a7cb8?auto=format&fit=crop&w=1400&q=88" },
  { url: "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1400&q=88" },
  { url: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1400&q=88" },
];

const fotoFinal =
  "https://images.unsplash.com/photo-1773243086564-a444f7d8a61b?auto=format&fit=crop&w=1800&q=88";

const passos = [
  {
    titulo: "Crie o projeto e organize as galerias",
    descricao: "Cada trabalho reúne galerias de fotos em um projeto, com um único link para o cliente.",
  },
  {
    titulo: "Envie, organize e compartilhe",
    descricao: "Adicione fotos por galeria, escolha capas e compartilhe o projeto inteiro por um único link.",
  },
  {
    titulo: "O cliente faz a seleção",
    descricao: "No link público do projeto, o cliente escolhe fotos por galeria, comenta e conclui a seleção sem criar conta.",
  },
  {
    titulo: "Siga até a entrega final",
    descricao: "As escolhas de cada galeria acompanham a preparação e a publicação das fotos finais.",
  },
];

const footerCopy = {
  pt: {
    tagline: "Cada fotografia merece uma entrega à altura.",
    rights: "Todos os direitos reservados.",
    product: "Produto",
    resources: "Recursos",
    account: "Conta",
    create: "Criar conta",
    help: "Central de ajuda",
    label: "FEITO PARA FOTÓGRAFOS",
    statement: "Seu trabalho merece ser apresentado com a mesma dedicação com que foi criado.",
  },
  en: {
    tagline: "Every photograph deserves a delivery that lives up to it.",
    rights: "All rights reserved.",
    product: "Product",
    resources: "Features",
    account: "Account",
    create: "Create account",
    help: "Help center",
    label: "MADE FOR PHOTOGRAPHERS",
    statement: "Your work deserves to be presented with the same care that went into creating it.",
  },
  es: {
    tagline: "Cada fotografía merece una entrega a su altura.",
    rights: "Todos los derechos reservados.",
    product: "Producto",
    resources: "Funciones",
    account: "Cuenta",
    create: "Crear cuenta",
    help: "Centro de ayuda",
    label: "HECHO PARA FOTÓGRAFOS",
    statement: "Tu trabajo merece presentarse con el mismo cuidado con el que fue creado.",
  },
} as const;

function Logo() {
  return (
    <svg viewBox="0 0 115 101" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="logoGradEditorial" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1196fc" />
          <stop offset="1" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
      <g fill="url(#logoGradEditorial)">
        <path d="M65.5 6.1C60.6 6.6 56.3 8.3 52.5 11.4 51.2 12.4 49.5 14.1 40.1 23.2 36.2 27 31.6 31.5 29.7 33.3 27.8 35.1 24.4 38.4 22.2 40.7 19.9 42.9 16.6 46.1 14.9 47.8 9.3 53.2 8.5 54 7.7 55.1 6.4 57.1 6 58.5 6 60.7 6 62.4 6.1 63 6.8 64.3 7.8 66.3 9.5 67.7 12 68.4 12.9 68.7 12.9 68.7 17 68.7 21.5 68.8 22.3 68.7 24.1 68.2 26.8 67.3 29 66 31.4 63.8 34.4 61 42.6 53.2 43.9 52 44.7 51.2 46.2 49.7 47.4 48.7 50.1 46.1 56.8 39.7 59.1 37.4 60.1 36.4 61.3 35.3 61.7 34.9 64.5 32.6 67.9 31.2 71.5 30.9 72.2 30.8 76.2 30.8 80.4 30.8 85.4 30.9 88.6 30.8 89.3 30.8 92.1 30.5 94.4 29.7 96.7 28.2 97.9 27.3 98.2 27.1 101.4 24.1 106.2 19.7 107 18.8 107.9 16.9 108.7 15.5 108.9 14.4 108.8 12.9 108.7 11 108.3 9.8 107 8.5 106.1 7.5 104.8 6.7 103.2 6.2 102.5 6 102.5 6 84.4 6 74.5 6 65.9 6 65.5 6.1" />
        <path d="M71.3 45.7C68.6 46.1 66 47.4 63.7 49.4 63.1 49.8 59.3 53.4 55 57.5 53.7 58.7 52.2 60.2 51.6 60.8 51 61.3 49.8 62.5 49 63.3 48.2 64.1 47.2 65 46.9 65.3 45.8 66.3 38 73.7 33.1 78.4 30.7 80.8 29.7 81.9 29 83 26.4 87.3 28 92.3 32.5 94.2 34.1 94.8 34.1 94.8 39.3 94.8 43.9 94.8 43.9 94.8 45 94.5 47.6 93.9 49.8 92.7 51.7 91 52.5 90.3 57.4 85.8 61.2 82.1 62.3 81.1 63.9 79.6 64.9 78.6 65.9 77.7 67.3 76.4 68 75.7 68.6 75.1 69.6 74.2 70.1 73.7 74.5 69.6 82.3 62.1 84.5 60 87.5 56.9 88.4 55.4 88.5 52.8 88.6 50.7 88 49.1 86.6 47.7 85.4 46.6 84.2 45.9 82.5 45.6 81.2 45.4 72.8 45.4 71.3 45.7" />
      </g>
    </svg>
  );
}

const ceremonyPicks = [0, 3, 5];
const galleries = [
  {nome:"Making of", fotos:86, escolhidas:0, status:"Aguardando cliente", foto:2, tone:"open", acao:"Adicionar fotos"},
  {nome:"Cerimônia", fotos:24, escolhidas:ceremonyPicks.length, status:"Aguardando cliente", foto:0, tone:"open", acao:"Adicionar fotos"},
  {nome:"Recepção", fotos:40, escolhidas:10, status:"Seleção finalizada", foto:4, tone:"done", acao:"Preparar entrega"},
];
const [makingOf, ceremony, reception] = galleries;

function DemoScreen({ etapa }: { etapa: number }) {
  const { t } = useI18n();
  if (etapa === 0) {
    return (
      <div className="lp2-demo-screen lp2-real-projects">
        <div className="lp2-real-page-head">
          <div>
            <small>{t("PROJETOS")}</small>
            <strong>{t("Seus trabalhos em um só lugar")}</strong>
            <p>{t("Cada projeto reúne suas galerias, seleção, entrega e um único link para o cliente.")}</p>
          </div>
          <span className="lp2-real-primary compact">{t("+ Novo projeto")}</span>
        </div>

        <div className="lp2-real-project-stats">
          <div><b>3</b><span>{t("Projetos")}</span></div>
          <div><b>3</b><span>{t("Projetos com fotos")}</span></div>
          <div><b>7</b><span>{t("Galerias de fotos")}</span></div>
        </div>

        <div className="lp2-real-project-toolbar">
          <div className="lp2-real-search">⌕ <span>{t("Buscar projeto, cliente ou galeria")}</span></div>
          <div className="lp2-real-project-filter">{t("Todos os projetos")} <span>⌄</span></div>
        </div>

        <div className="lp2-real-project-list">
          {[
            {nome:"Casamento Marina & Pedro",cliente:"Marina Alves",pastas:3,foto:0,atualizado:t("Atualizado hoje")},
            {nome:"Ensaio Família Alves",cliente:"Família Alves",pastas:2,foto:1,atualizado:t("Atualizado há 2 dias")},
            {nome:"Ensaio Gestante Juliana",cliente:"Juliana Souza",pastas:2,foto:3,atualizado:t("Atualizado há 5 dias")},
          ].map((projeto) => (
            <div className="lp2-real-project-row" key={projeto.nome}>
              <div className="lp2-real-project-cover" style={{backgroundImage:'url("' + fotosGaleria[projeto.foto].url + '")'}} />
              <div className="lp2-real-project-info">
                <strong>{t(projeto.nome)}</strong>
                <small>{t(projeto.cliente)}<br/>{projeto.atualizado}</small>
                <span>{`${projeto.pastas} ${t(projeto.pastas===1?"galeria":"galerias")}`}</span>
              </div>
              <span className="lp2-real-project-action">{t("Abrir projeto →")}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (etapa === 1) {
    return (
      <div className="lp2-demo-screen lp2-real-project-folders lp2-real-workspace">
        <div className="lp2-real-workspace-back">{t("‹ Voltar aos projetos")}</div>
        <div className="lp2-real-workspace-head">
          <div><small>{t("ESPAÇO DE TRABALHO")}</small><strong>{t("Casamento Marina & Pedro")}</strong></div>
          <div className="lp2-real-workspace-actions">
            <span className="lp2-real-primary compact">{t("+ Nova galeria")}</span>
            <span className="lp2-real-secondary">{t("Compartilhar")}</span>
            <span className="lp2-real-secondary more">{t("Mais ···")}</span>
          </div>
        </div>
        <div className="lp2-real-workspace-tabs" aria-label={t("Etapas do projeto")}>
          <span className="on">{t("Aguardando cliente")}</span><span>{t("Seleção finalizada")}</span><span>{t("Preparando entrega")}</span><span>{t("Entregue")}</span>
        </div>
        <div className="lp2-real-workspace-overview">
          <div className="lp2-real-workspace-overview-card next">
            <div className="lp2-real-workspace-overview-photo" style={{backgroundImage:'url("' + fotosGaleria[0].url + '")'}}/>
            <div><small>{t("PRÓXIMO PASSO")}</small><strong>{t("Compartilhar projeto")}</strong><span>{t("Copiar link, WhatsApp ou e-mail")}</span></div>
          </div>
          <div className="lp2-real-workspace-overview-card link">
            <small>{t("ACESSO DO CLIENTE")}</small><strong>{t("Link do projeto")}</strong>
            <p>{t("Todas as galerias publicadas no mesmo link.")}</p>
            <span className="lp2-real-workspace-copy">foturax.com.br/p/marina-pedro-a17b42ce <b>{t("Copiar")}</b></span>
          </div>
        </div>
        <div className="lp2-real-workspace-metrics">
          <span><b>3</b> {t("Galerias")}</span><span><b>{galleries.reduce((sum,g)=>sum+g.fotos,0)}</b> {t("Provas")}</span><span><b>{galleries.reduce((sum,g)=>sum+g.escolhidas,0)}</b> {t("Fotos selecionadas")}</span>
        </div>
        <div className="lp2-real-folders-head">
          <div><small>{t("GALERIAS DO PROJETO")}</small><strong>{t("Organize suas galerias")}</strong><small>{t("Gerencie fotos, visibilidade e ordem de exibição.")}</small></div>
          <span className="lp2-real-workspace-published">{t("◉ 3 publicadas")}</span>
        </div>
        <div className="lp2-real-folder-list">
          {galleries.map(pasta=>(
            <div className="lp2-real-folder-row lp2-real-workspace-folder" key={pasta.nome}>
              <div className="lp2-real-folder-cover" style={{backgroundImage:'url("' + fotosGaleria[pasta.foto].url + '")'}}/>
              <div className="lp2-real-folder-info"><strong>{t(pasta.nome)}</strong><small>{`${pasta.fotos} ${t(pasta.fotos===1?"foto":"fotos")} · ${t("Publicada")}`}</small></div>
              <span className={"lp2-real-workspace-pill " + pasta.tone}>{t(pasta.status)}</span>
              <span className="lp2-real-workspace-row-action">{t(pasta.acao)}</span>
              <span className="lp2-real-workspace-menu-dots" aria-hidden="true">···</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (etapa === 2) {
    return (
      <div className="lp2-demo-screen lp2-real-public lp2-real-public-current">
        <div className="lp2-real-public-hero" style={{ backgroundImage: 'url("' + fotosGaleria[0].url + '")' }}>
          <div className="lp2-real-public-brand">STUDIO AURORA</div>
          <div><strong>Marina & Pedro</strong></div>
        </div>
        <div className="lp2-real-public-head">
          <div className="lp2-real-public-avatar">A</div>
          <div className="lp2-real-public-title"><strong>{t("Casamento Marina & Pedro")}</strong><span>STUDIO AURORA</span></div>
          <span className="lp2-real-public-count">{ceremony.fotos} {t("fotos")}</span>
          <span className="lp2-real-public-more" aria-label={t("Mais opções")}>···</span>
        </div>
        <div className="lp2-real-public-gallery-name">{t("Cerimônia")} <span>{ceremony.fotos} {t("fotos na galeria")}</span></div>
        <div className="lp2-real-public-grid">
          {[2,0,3,1,6,4,5,7].map((foto,index)=>(
            <div key={index} style={{backgroundImage:'url("' + fotosGaleria[foto].url + '")'}}>
              <span className={"lp2-real-check" + (ceremonyPicks.includes(index)?" on":"")}>{ceremonyPicks.includes(index)?"✓":""}</span>
              {index===3&&<i className="lp2-real-comment">●</i>}
            </div>
          ))}
        </div>
        <div className="lp2-real-selection-bar"><span>{ceremony.escolhidas} {t("selecionadas")}</span><b>{t("Finalizar seleção")}</b></div>
      </div>
    );
  }

  return (
    <div className="lp2-demo-screen lp2-real-selections lp2-real-workspace">
      <div className="lp2-real-workspace-back">{t("‹ Voltar aos projetos")}</div>
      <div className="lp2-real-workspace-head">
        <div><small>{t("ESPAÇO DE TRABALHO")}</small><strong>{t("Casamento Marina & Pedro")}</strong></div>
        <div className="lp2-real-workspace-actions"><span className="lp2-real-primary compact">{t("+ Nova galeria")}</span><span className="lp2-real-secondary">{t("Compartilhar")}</span><span className="lp2-real-secondary more">{t("Mais ···")}</span></div>
      </div>
      <div className="lp2-real-workspace-tabs" aria-label={t("Etapas do projeto")}>
        <span>{t("Aguardando cliente")}</span><span>{t("Seleção finalizada")}</span><span>{t("Preparando entrega")}</span><span className="on">{t("Entregue")}</span>
      </div>
      <div className="lp2-real-delivery-section">
        <div className="lp2-real-delivery-heading">
          <small>{t("ENTREGA")}</small>
          <strong>{t("Acompanhe cada galeria até a publicação")}</strong>
          <p>{t("O cliente recebe todas as galerias pelo mesmo link.")}</p>
        </div>
        <div className="lp2-real-delivery-list">
          {[
            {...makingOf,desc:`${makingOf.fotos} ${t("provas · aguardando escolhas")}`,action:"Ver galeria"},
            {...ceremony,desc:`${ceremony.escolhidas} ${t("fotos escolhidas · 1 comentário")}`,status:"Preparando entrega",tone:"prep",action:"Preparar entrega"},
            {...reception,desc:`${reception.escolhidas} ${t("fotos finais publicadas")}`,status:"Entregue",action:"Ver entrega"},
          ].map(item=>(
            <div className="lp2-real-delivery-row" key={item.nome}>
              <div className="lp2-real-folder-cover" style={{backgroundImage:'url("' + fotosGaleria[item.foto].url + '")'}}/>
              <div className="lp2-real-folder-info"><strong>{t(item.nome)}</strong><small>{item.desc}</small></div>
              <span className={"lp2-real-workspace-pill " + item.tone}>{t(item.status)}</span>
              <span className="lp2-real-workspace-row-action">{t(item.action)}</span>
            </div>
          ))}
        </div>
        <div className="lp2-real-project-share"><b>{t("O projeto acompanha cada etapa")}</b><span>{t("Consulte Atividade e Vendas pelo menu Mais do projeto.")}</span></div>
      </div>
    </div>
  );
}

export default function Home({ initialCurrency, videoAsPageBackground = false, suppressLandingAnalytics = false }: { initialCurrency: PricingCurrency; videoAsPageBackground?: boolean; suppressLandingAnalytics?: boolean }) {
  const { locale, t } = useI18n();
  const supabase = useMemo(() => createClient(), []);
  const [fromGallery,setFromGallery]=useState(false);
  const [logado, setLogado] = useState(false);
  const [etapaAtiva, setEtapaAtiva] = useState(0);

  useEffect(() => {
    let ativo = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (ativo) setLogado(Boolean(data.user));
    });
    return () => { ativo = false; };
  }, [supabase]);

  useEffect(() => {
    // A prévia não contamina as métricas reais; o site público continua registrando visitas.
    if (suppressLandingAnalytics) return;
    setFromGallery(new URLSearchParams(window.location.search).get("utm_source")==="galeria");
    registrarEventoProduto("landing_view", {
      rota: "/",
      detalhes: utmAtual(),
    });
  }, [suppressLandingAnalytics]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setEtapaAtiva((atual) => (atual + 1) % passos.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, []);

  function rastrearCriacao(origem: string, plano?: string) {
    if (logado || suppressLandingAnalytics) return;
    registrarEventoProduto("landing_signup_clicked", {
      rota: "/",
      detalhes: {
        ...utmAtual(),
        origem,
        ...(plano ? { plano } : {}),
      },
    });
  }

  const footerText = footerCopy[locale];
  const destinoPrincipal = withLocalePath(logado ? "/dashboard" : "/login?modo=cadastro"+(fromGallery?"&utm_source=galeria":""), locale);
  const destinoLogin = withLocalePath(logado ? "/dashboard" : "/login", locale);

  return (
    <div className="lp2">
      <header className="lp2-nav">
        <a className="lp2-brand" href={withLocalePath("/", locale)} aria-label="Fotura"><Logo /><strong>FOTURA</strong></a>
        <nav className="lp2-navlinks">
          <a href="#experiencia">{t("Galeria")}</a>
          <a href="#fluxo">{t("Como funciona")}</a>
          <a href="#planos">{t("Planos")}</a>
          <a href="#faq">{t("Dúvidas")}</a>
        </nav>
        <div className="lp2-actions">
          <LanguageSwitcher compact />
          <a className="lp2-btn" href={destinoLogin}>{logado ? t("Painel") : t("Entrar")}</a>
          <a className="lp2-btn lp2-btn-primary" href={destinoPrincipal} onClick={() => rastrearCriacao("header")}>
            {logado ? t("Abrir Fotura") : t("Criar conta")}
          </a>
        </div>
      </header>

      <main>
        <section className="lp2-hero lp2-hero-cinematic" id="experiencia">
          {!videoAsPageBackground && <LandingHeroVideo />}
          <div className="lp2-hero-copy">
            <div className="lp2-kicker">{t("Galerias para selecionar e entregar fotografias")}</div>
            <h1>{t("Sua fotografia merece uma")}{" "}<span className="lp2-serif lp2-gradient-word">{t("entrega")}</span>{" "}{t("à altura.")}</h1>
            <p>
              {t("Compartilhe suas fotos com um único link. Seu cliente escolhe as favoritas, deixa comentários e recebe a entrega em uma galeria com a identidade do seu estúdio.")}
            </p>
            <div className="lp2-hero-actions">
              <a className="lp2-btn lp2-btn-primary" href={destinoPrincipal} onClick={() => rastrearCriacao("hero")}>
                {logado ? t("Ir para o painel") : t("Criar galeria grátis")} <span>→</span>
              </a>
              <a className="lp2-btn" href="#fluxo">{t("Ver como funciona")}</a>
            </div>
            <div className="lp2-micro"><b>●</b> {t("Plano grátis disponível · seu cliente não precisa criar conta").replaceAll(" · ", "\u00a0·\u00a0")}</div>
          </div>


        </section>

        <LandingCinematicShowcase locale={locale} />

        <section className="lp2-demo" id="fluxo">
          <div className="lp2-shell">
            <div className="lp2-section-head">
              <div>
                <div className="lp2-kicker">{t("Da organização à entrega")}</div>
                <h2>{t("Do envio à escolha final.")}<br />{t("Tudo em um só lugar.")}</h2>
              </div>
              <p>
                {t("Crie o projeto, organize as galerias e receba as escolhas do cliente por um único link, sem mensagens soltas ou listas de arquivos.")}
              </p>
            </div>

            <div className="lp2-demo-grid">
              <div className="lp2-steps">
                {passos.map((passo, index) => (
                  <button
                    className={"lp2-step" + (etapaAtiva === index ? " active" : "")}
                    key={passo.titulo}
                    type="button"
                    onClick={() => setEtapaAtiva(index)}
                  >
                    <span className="lp2-step-n">0{index + 1}</span>
                    <span>
                      <strong>{t(passo.titulo)}</strong>
                      <small>{t(passo.descricao)}</small>
                    </span>
                    {etapaAtiva === index && <i className="lp2-step-progress" aria-hidden="true" />}
                  </button>
                ))}
              </div>

              <div className="lp2-demo-frame" aria-live="polite">
                <div className="lp2-demo-browser">
                  <div className="lp2-browserbar"><i /><i /><i /></div>
                  <div className={"lp2-demo-body" + (etapaAtiva === 2 ? " public-view" : "")}>
                    {etapaAtiva !== 2 && (
                      <aside className="lp2-demo-side">
                        <div className="lp2-demo-logo">FOTURA</div>
                        {["Painel","Projetos","Clientes","Vendas","Planos","Configurações","Ajuda e feedback"].map((item) => (
                          <div
                            className={
                              "lp2-demo-navitem" +
                              (item === "Projetos" ? " on" : "")
                            }
                            key={item}
                          >
                            <span className="lp2-demo-navglyph" aria-hidden="true">{item === "Projetos" ? "▱" : item === "Painel" ? "▦" : item === "Clientes" ? "♙" : item === "Vendas" ? "↗" : item === "Planos" ? "▤" : item === "Configurações" ? "⚙" : "?"}</span>
                            {t(item)}
                          </div>
                        ))}
                      </aside>
                    )}
                    <div className="lp2-demo-main">
                      <DemoScreen etapa={etapaAtiva} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="lp2-pricing" id="planos">
          <div className="lp2-shell">
            <div className="lp2-pricing-head">
              <div>
                <div className="lp2-kicker">{t("Planos")}</div>
                <h2>{t("Comece grátis.")}<br />{t("Cresça no seu ritmo.")}</h2>
              </div>
              <p>
                {t("Organize quantos projetos, galerias e clientes precisar. Escolha seu plano pelo espaço para guardar fotos e pelas opções de personalização.")}
              </p>
            </div>

            <div className="lp2-prices">
              {planos.map((plano) => (
                <article className={"lp2-plan" + (plano.destaque ? " hot" : "")} key={plano.nome}>
                  <div className="lp2-plan-top">
                    <h3>{t(plano.nome)}</h3>
                    {plano.destaque && <span className="lp2-popular">{t("Mais indicado")}</span>}
                  </div>
                  <div className="lp2-price">
                    {formatPricingAmount(
                      plano.codigo === "gratis" ? 0 : approvedMonthlyPrice(plano.codigo, initialCurrency) ?? 0,
                      initialCurrency,
                      locale,
                    )}
                  </div>
                  <div className="lp2-per">{t("por mês")}</div>
                  <ul>{plano.itens.map((item) => <li key={item}>{t(item)}</li>)}
                      {locale === "pt" && plano.codigo !== "gratis" && <li>Venda de fotos extras via PIX direto</li>}
                      <li>{locale === "en" ? `Upload up to ${plano.uploadMensalGb?.toLocaleString("en-US")} GB of photos each month` : locale === "es" ? `Envía hasta ${plano.uploadMensalGb?.toLocaleString("es-ES")} GB de fotos al mes` : `Envie até ${plano.uploadMensalGb?.toLocaleString("pt-BR")} GB de fotos por mês`}</li>
                      <li>{plano.envioEmail ? (locale === "en" ? "Gallery invitations and delivery notices by email" : locale === "es" ? "Invitaciones y avisos de entrega por correo" : "Convites e avisos de entrega por e-mail") : (locale === "en" ? "Share by link; emails require a paid plan" : locale === "es" ? "Compartir por enlace; correos requieren un plan de pago" : "Compartilhe por link; e-mails exigem plano pago")}</li></ul>
                  <a
                    className="lp2-btn"
                    href={plano.codigo === "gratis" ? destinoPrincipal : logado
                      ? withLocalePath(subscriptionPath(plano.codigo), locale)
                      : destinoPrincipal + "&plano=" + plano.codigo}
                    onClick={() => rastrearCriacao("planos", plano.nome.toLowerCase())}
                  >
                    {plano.nome === "Grátis" ? t("Começar grátis") : t("Escolher") + " " + t(plano.nome)}
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp2-faq" id="faq">
          <div className="lp2-shell lp2-faq-grid">
            <div className="lp2-faq-intro">
              <div className="lp2-kicker">{t("Dúvidas")}</div>
              <h2>{t("O essencial, antes de começar.")}</h2>
              <p>{t("Respostas claras antes de escolher.")}</p>
            </div>
            <div className="lp2-faq-list">
              <details><summary>{t("Meu cliente precisa criar uma conta?")}</summary><p>{t("Não. Ele acessa a galeria pelo link enviado por você e, quando necessário, informa apenas a senha da galeria.")}</p></details>
              <details><summary>{t("Qual é a diferença entre espaço para fotos e envio mensal?")}</summary><p>{t("O espaço para fotos é o total que você pode manter guardado no Fotura. O envio mensal é o volume de novas fotos que pode adicionar a cada mês. Os limites e as regras de uso variam conforme o plano.")}</p></details>
              <details><summary>{t("Meu cliente pode escolher as fotos favoritas?")}</summary><p>{t("Sim. Seu cliente pode selecionar as favoritas e comentar em cada foto. Você também pode definir um limite de escolhas.")}</p></details>
              <details><summary>{t("Posso colocar minha marca nas galerias?")}</summary><p>{t("Sim. Você pode personalizar a galeria com a identidade do seu estúdio. As opções de capa variam conforme o plano escolhido.")}</p></details>
              <details><summary>{t("Posso cancelar quando quiser?")}</summary><p>{t("Sim. Você pode cancelar a assinatura quando quiser. O plano continua ativo até o fim do período já contratado.")}</p></details>
            </div>
          </div>
        </section>

        <section
          className="lp2-final"
          style={{ backgroundImage: 'url("' + fotoFinal + '")' }}
        >
          <div className="lp2-final-inner">
            <h2>{t("A entrega também faz parte da fotografia.")}</h2>
            <p>{t("Apresente o trabalho, receba a escolha do cliente e continue o processo sem perder o contexto de cada foto.")}</p>
            <a className="lp2-btn lp2-btn-primary" href={destinoPrincipal} onClick={() => rastrearCriacao("cta_final")}>
              {logado ? t("Abrir meu painel") : t("Criar galeria grátis")} <span>→</span>
            </a>
          </div>
        </section>
      </main>

      <footer className="lp2-footer">
        <div className="lp2-shell lp2-footer-inner">
          <div className="lp2-footer-grid">
            <div className="lp2-footer-brand">
              <a className="lp2-brand" href={withLocalePath("/", locale)} aria-label="Fotura">
                <Logo /><strong>FOTURA</strong>
              </a>
              <p>{footerText.tagline}</p>
            </div>

            <nav className="lp2-footer-column lp2-footer-product" aria-label={footerText.product}>
              <h3>{footerText.product}</h3>
              <a href="#experiencia">{footerText.resources}</a>
              <a href="#planos">{t("Planos")}</a>
              <a href="#fluxo">{t("Como funciona")}</a>
            </nav>

            <nav className="lp2-footer-column lp2-footer-account" aria-label={footerText.account}>
              <h3>{footerText.account}</h3>
              <a href={destinoLogin}>{logado ? t("Painel") : t("Entrar")}</a>
              <a href={destinoPrincipal} onClick={() => rastrearCriacao("footer")}>{logado ? t("Abrir meu painel") : footerText.create}</a>
              <a href={withLocalePath("/ajuda", locale)}>{footerText.help}</a>
              <a href="mailto:contato@foturax.com.br">contato@foturax.com.br</a>
            </nav>

            <div className="lp2-footer-statement">
              <span>{footerText.label}</span>
              <p>{footerText.statement}</p>
            </div>
          </div>

          <div className="lp2-footer-bottom">
            <small>{`© ${new Date().getFullYear()} Fotura. ${footerText.rights}`}<span style={{display:"block"}}>{t("Fotos demonstrativas via Unsplash")}</span></small>
            <div className="lp2-footer-legal">
              <a href={withLocalePath("/termos", locale)}>{t("Termos")}</a>
              <a href={withLocalePath("/privacidade", locale)}>{t("Privacidade")}</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
