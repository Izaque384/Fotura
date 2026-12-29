"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "../lib/supabase-client";
import { registrarEventoProduto, utmAtual } from "../lib/product-analytics";
import "./landing-editorial.css";
import LanguageSwitcher from "./components/LanguageSwitcher";
import LandingCinematicShowcase from "./components/LandingCinematicShowcase";
import LandingFeatures from "./components/LandingFeatures";
import LandingNumbers from "./components/LandingNumbers";
import LandingHeroVideo from "./components/LandingHeroVideo";
import { useI18n } from "./components/I18nProvider";
import { withLocalePath } from "../lib/i18n";
import { approvedMonthlyPrice, formatPricingAmount, type PricingCurrency } from "../lib/pricing-markets";
import { subscriptionPath } from "../lib/landing-plan";
import { PLANOS_FOTURA } from "../lib/billing-plans";

import { catalog, publicPlans as codigosPlanos } from "../lib/plan-benefits";

const planos=codigosPlanos.map(codigo=>{
  const plano=PLANOS_FOTURA[codigo];
  return{
    codigo,
    nome:plano.nome,
    destaque:codigo==="profissional",
    uploadMensalGb:plano.limites.uploadMensalGb,
    storage:plano.limites.armazenamentoGb,
  };
});

const fotoFinal =
  "https://images.unsplash.com/photo-1773243086564-a444f7d8a61b?auto=format&fit=crop&w=1800&q=88";

const footerCopy = {
  pt: {
    opening: "Abertura cinematográfica",
    shortOpening: "Abertura",
    rights: "Todos os direitos reservados.",
    product: "Produto",
    resources: "Recursos",
    account: "Conta",
    create: "Criar conta grátis",
    dashboard: "Meu painel",
    projects: "Meus projetos",
    settings: "Configurações",
    help: "Central de ajuda",
    support: "Suporte",
    faq: "Dúvidas frequentes",
    contact: "Fale conosco",
  },
  en: {
    opening: "Cinematic introduction",
    shortOpening: "Intro",
    rights: "All rights reserved.",
    product: "Product",
    resources: "Features",
    account: "Account",
    create: "Create a free account",
    dashboard: "My dashboard",
    projects: "My projects",
    settings: "Settings",
    help: "Help center",
    support: "Support",
    faq: "Frequently asked questions",
    contact: "Contact us",
  },
  es: {
    opening: "Apertura cinematográfica",
    shortOpening: "Apertura",
    rights: "Todos los derechos reservados.",
    product: "Producto",
    resources: "Funciones",
    account: "Cuenta",
    create: "Crear cuenta gratis",
    dashboard: "Mi panel",
    projects: "Mis proyectos",
    settings: "Configuración",
    help: "Centro de ayuda",
    support: "Soporte",
    faq: "Preguntas frecuentes",
    contact: "Contáctanos",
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

export default function Home({ initialCurrency, videoAsPageBackground = false, suppressLandingAnalytics = false }: { initialCurrency: PricingCurrency; videoAsPageBackground?: boolean; suppressLandingAnalytics?: boolean }) {
  const { locale, t } = useI18n();
  const supabase = useMemo(() => createClient(), []);
  const [fromGallery,setFromGallery]=useState(false);
  const [logado, setLogado] = useState(false);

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

  const {l,features,keys,benefits,highlights,intro}=catalog(locale);
  const footerText = footerCopy[locale];
  const destinoPrincipal = withLocalePath(logado ? "/dashboard" : "/login?modo=cadastro"+(fromGallery?"&utm_source=galeria":""), locale);
  const destinoLogin = withLocalePath(logado ? "/dashboard" : "/login", locale);

  return (
    <div className="lp2">
      <header className="lp2-nav">
        <a className="lp2-brand" href={withLocalePath("/", locale)} aria-label="Fotura"><Logo /><strong>FOTURA</strong></a>
        <nav className="lp2-navlinks">
          <a href="#abertura">{footerText.shortOpening}</a>
          <a href="#fluxo">{footerText.resources}</a>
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
              {t("Com um só link, seu cliente escolhe as favoritas, deixa comentários e recebe as fotos finais em uma galeria com a sua marca.")}
            </p>
            <div className="lp2-hero-actions">
              <a className="lp2-btn lp2-btn-primary" href={destinoPrincipal} onClick={() => rastrearCriacao("hero")}>
                {logado ? t("Ir para o painel") : t("Criar galeria grátis")} <span>→</span>
              </a>
            </div>
          </div>


        </section>

        <LandingCinematicShowcase locale={locale} />

        <LandingFeatures locale={locale} />
        <LandingNumbers locale={locale} />

        <section className="lp2-pricing" id="planos">
          <div className="lp2-shell">
            <div className="lp2-pricing-head">
              <div>
                <div className="lp2-kicker">{t("Planos")}</div>
                <h2>{t("Comece grátis.")}<br />{t("Cresça no seu ritmo.")}</h2>
              </div>
              <p>
                {l("Crie projetos, galerias e cadastre clientes sem limite de quantidade. Escolha o espaço e os recursos que combinam com sua rotina.","Unlimited projects, galleries and clients. Choose the storage and tools that fit your work.","Proyectos, galerías y clientes ilimitados. Elige el espacio y las herramientas para tu trabajo.")}
              </p>
            </div>

            <div className="lp2-prices">
              {planos.map((plano) => (
                <article className={"lp2-plan" + (plano.destaque ? " hot" : "")} key={plano.nome}>
                  <div className="lp2-plan-top">
                    <h3>{t(plano.nome)}</h3>
                    {plano.destaque && <span className="lp2-popular">{t("Mais indicado")}</span>}
                  </div>
                  <p className="lp2-audience">{intro[plano.codigo]}</p>
                  <div className="lp2-price">
                    {formatPricingAmount(
                      plano.codigo === "gratis" ? 0 : approvedMonthlyPrice(plano.codigo, initialCurrency) ?? 0,
                      initialCurrency,
                      locale,
                    )}
                  </div>
                  <div className="lp2-per">{t("por mês")}</div>
                  <strong className="lp2-space">{plano.storage} GB {l("de armazenamento","of storage","de almacenamiento")}</strong>
                  <ul>{highlights(plano.codigo).map(item=><li key={item}>{item}</li>)}</ul>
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
            <details className="lp2-comparison">
              <summary>{l("Comparar todos os recursos","Compare all features","Comparar todas las funciones")}</summary>
              <div tabIndex={0} role="region" aria-label={t("Planos")}>
                <table>
                  <thead><tr><th scope="col">{footerText.resources}</th>{planos.map(p=><th scope="col" key={p.codigo}>{t(p.nome)}</th>)}</tr></thead>
                  <tbody>
                    <tr><th scope="row">{l("Armazenamento","Storage","Almacenamiento")}</th>{planos.map(p=><td key={p.codigo}>{p.storage} GB</td>)}</tr>
                    <tr><th scope="row">{l("Envios mensais","Monthly uploads","Envíos mensuales")}</th>{planos.map(p=><td key={p.codigo}>{p.uploadMensalGb?.toLocaleString(locale)} GB</td>)}</tr>
                    {keys.map(key=><tr key={key}><th scope="row">{features[key]}</th>{planos.map(p=><td key={p.codigo}>{benefits(p.codigo)[key]?l("Sim","Yes","Sí"):l("Não","No","No")}</td>)}</tr>)}
                  </tbody>
                </table>
              </div>
              <p>{l("O armazenamento é o espaço ocupado pelos arquivos guardados. A franquia de envios reinicia todo mês e inclui reenvios e arquivos excluídos depois do envio.","Storage counts files you keep. Monthly uploads reset each month and include reuploads and files later deleted.","El almacenamiento cuenta los archivos guardados. Los envíos se renuevan cada mes e incluyen reenvíos y archivos eliminados después.")}</p>
            </details>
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
              <details><summary>{t("Qual é a diferença entre espaço para fotos e envio mensal?")}</summary><p>{l("O espaço é o total que pode manter guardado. A franquia mensal conta fotos e vídeos de abertura enviados no mês, incluindo reenvios. Excluir um arquivo libera espaço, mas não devolve a franquia usada.","Storage is the space in use. Monthly uploads include photos, intro videos and reuploads. Deleting files frees space but does not restore your monthly allowance.","El almacenamiento es el espacio ocupado. Los envíos incluyen fotos, vídeos de apertura y reenvíos. Eliminar archivos libera espacio sin recuperar la cuota mensual.")}</p></details>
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
              <p>{t("Sua fotografia merece uma")}{" "}<em>{t("entrega")}</em>{" "}{t("à altura.")}</p>
            </div>

            <nav className="lp2-footer-column lp2-footer-product" aria-label={footerText.product}>
              <h3>{footerText.product}</h3>
              <a href="#abertura">{footerText.opening}</a>
              <a href="#fluxo">{footerText.resources}</a>
              <a href="#planos">{t("Planos")}</a>
            </nav>

            <nav className="lp2-footer-column lp2-footer-account" aria-label={footerText.account}>
              <h3>{footerText.account}</h3>
              {logado ? (
                <>
                  <a href={destinoLogin}>{footerText.dashboard}</a>
                  <a href={withLocalePath("/dashboard/projetos", locale)}>{footerText.projects}</a>
                  <a href={withLocalePath("/configuracoes", locale)}>{footerText.settings}</a>
                </>
              ) : (
                <>
                  <a href={destinoLogin}>{t("Entrar")}</a>
                  <a href={destinoPrincipal} onClick={() => rastrearCriacao("footer")}>{footerText.create}</a>
                </>
              )}
            </nav>

            <nav className="lp2-footer-column lp2-footer-support" aria-label={footerText.support}>
              <h3>{footerText.support}</h3>
              <a href="#faq">{footerText.faq}</a>
              <a href={withLocalePath("/ajuda", locale)}>{footerText.help}</a>
              <a href="mailto:contato@foturax.com.br">{footerText.contact}</a>
            </nav>
          </div>

          <div className="lp2-footer-bottom">
            <small>{`© ${new Date().getFullYear()} Fotura. ${footerText.rights}`}{" "}{t("Fotos demonstrativas via Unsplash")}</small>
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
