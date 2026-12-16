"use client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadIcon,
  EyeIcon,
  FolderIcon,
  GridIcon,
  ImageIcon,
  ListIcon,
  PlusIcon,
  CheckIcon,
} from "../components/FoturaIcons";
import { publicCoverFont } from "../components/PublicProjectHero";
import s from "./studio.module.css";
const covers = [
  "/hero/casamento-por-do-sol.webp",
  ...[
    "1524504388940-b1c1722653e1",
    "1492684223066-81342ee5ff30",
    "1511895426328-dc8714191300",
    "1519741497674-611481863552",
    "1534528741775-53994a69daeb",
    "1529636798458-92182e662485",
    "1511795409834-ef04bbd61622",
    "1511285560929-80b456fea0bc",
    "1517457373958-b7bdd4587205",
  ].map(
    (id) =>
      "https://images.unsplash.com/photo-" +
      id +
      "?auto=format&fit=crop&w=960&q=82",
  ),
];
const initial = [
  {
    name: "Marina & Rafael",
    type: "Casamento",
    count: 482,
    phase: "Em seleção",
    pic: 0,
  },
  {
    name: "Laura Mendes",
    type: "Editorial",
    count: 86,
    phase: "Em seleção",
    pic: 1,
  },
  {
    name: "Festival Aurora",
    type: "Evento",
    count: 326,
    phase: "Entregue",
    pic: 2,
  },
  {
    name: "Família Costa",
    type: "Ensaio",
    count: 124,
    phase: "Em edição",
    pic: 3,
  },
  {
    name: "Sofia & Pedro",
    type: "Casamento",
    count: 380,
    phase: "Entregue",
    pic: 4,
  },
  {
    name: "Clara Alves",
    type: "Retrato",
    count: 62,
    phase: "Em edição",
    pic: 5,
  },
];
type Project = (typeof initial)[number];
const tabs = [
  "Início",
  "Meus projetos",
  "Clientes",
  "Minhas vendas",
  "Atividade",
];
const events = [
  { label: "Seleção finalizada", id: 3, time: "5 min", Icon: CheckIcon },
  { label: "Galeria visualizada", id: 0, time: "18 min", Icon: EyeIcon },
  { label: "Download concluído", id: 2, time: "1 h", Icon: DownloadIcon },
  { label: "12 fotos selecionadas", id: 1, time: "2 h", Icon: ImageIcon },
  { label: "Galeria entregue", id: 4, time: "Ontem", Icon: FolderIcon },
];
const paths = {
  search: "M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  moon: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z",
  bell: "M5 11a7 7 0 1 1 14 0l2 6H3zM10 20q2 3 4 0",
  menu: "M3 6h18M3 12h18M3 18h18",
  focus:
    "M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  panel: "M3 5h18v14H3zM9 5v14",
  cloud: "M6 18a4.5 4.5 0 0 1-.5-9A6.5 6.5 0 0 1 18 10a4 4 0 0 1 0 8Z",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  );
}
function Photo({ i }: { i: number }) {
  return (
    <img
      src={covers[i]}
      alt=""
      style={{
        objectPosition: i === 1 ? "50% 29%" : i === 0 ? "65% 47%" : "center",
      }}
      onError={(e) => {
        if (i) e.currentTarget.src = covers[0];
      }}
    />
  );
}
const sales = [420, 230, 780, 155];
const money = (v: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
const months = "Jan Fev Mar Abr Mai Jun Jul Ago Set Out Nov Dez".split(" ");
const results = [
  640,
  940,
  710,
  1320,
  780,
  1190,
  1780,
  1230,
  1460,
  1920,
  2240,
  sales.reduce((a, b) => a + b),
];
const volumes = [32, 45, 37, 62, 39, 57, 82, 64, 73, 91, 110, 76];
const stages = ["Em seleção", "Em edição", "Entregue"];
function Performance({ hidden }: { hidden: boolean }) {
  const [items, set] = useState(false),
    [line, toggle] = useState(false),
    [index, focus] = useState<number | null>(null);
  const values = items ? volumes : results,
    max = items ? 120 : 2400;
  const coords = values.map((v, i) => [(i + 0.5) * 50, 180 - (180 * v) / max]);
  const concealed = hidden && !items;
  return (
    <section className={s.box}>
      <div className={s.heading}>
        <h2>Desempenho mensal</h2>
        <div className={s.metrics}>
          {["Vendas", "Fotos vendidas"].map((a, i) => (
            <button
              key={a}
              aria-pressed={i === Number(items)}
              onClick={() => set(!!i)}
            >
              {a}
            </button>
          ))}
        </div>
      </div>
      <div className={s.graph}>
        <div className={s.between}>
          <span className={s.legend}>2026</span>
          <div className={s.switches}>
            {["Barras", "Linha"].map((a, i) => (
              <button
                key={a}
                aria-label={a}
                title={a}
                aria-pressed={i === Number(line)}
                onClick={() => toggle(!!i)}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path
                    d={
                      i
                        ? "M3 3v18h18M5 15l5-7 5 4 6-8"
                        : "M3 21h18M6 17v-5m6 5V4m6 13V8"
                    }
                  />
                </svg>
              </button>
            ))}
          </div>
        </div>
        <div
          className={s.plot}
          data-hidden={concealed}
          onMouseLeave={() => focus(null)}
        >
          {[4, 3, 2, 1, 0].map((n) => (
            <div
              key={n}
              className={s.guide}
              style={{ top: (4 - n) * 25 + "%" }}
            >
              <span>
                {concealed
                  ? "•••"
                  : (items ? "" : "R$ ") +
                    ((max * n) / 4).toLocaleString("pt-BR")}
              </span>
            </div>
          ))}
          {line && !concealed && (
            <svg
              className={s.line}
              viewBox="0 0 600 180"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="wash" x2="0" y2="1">
                  <stop stopColor="#775efa" stopOpacity=".22" />
                  <stop offset="1" stopColor="#775efa" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d={"M25 180L" + coords.join(" ") + "L575 180Z"}
                fill="url(#wash)"
              />
              <polyline
                points={coords.join(" ")}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          )}
          {values.map((n, i) => {
            const info = concealed
              ? "•••"
              : items
                ? n + " fotos"
                : "R$ " + money(n);
            return (
              <button
                key={i}
                aria-label={months[i] + " · " + info}
                onFocus={() => focus(i)}
                onMouseEnter={() => focus(i)}
                onBlur={() => focus(null)}
                onClick={() => focus(i)}
              >
                <small>{months[i]}</small>
                {!concealed &&
                  (line ? (
                    <i style={{ bottom: (n / max) * 100 + "%" }} />
                  ) : (
                    <b style={{ height: (n / max) * 100 + "%" }} />
                  ))}
                {index === i && (
                  <span
                    style={{
                      left: i < 2 ? "0" : i > 9 ? "auto" : "50%",
                      right: i > 9 ? 0 : "auto",
                      transform: i >= 2 && i <= 9 ? "translateX(-50%)" : "none",
                    }}
                  >
                    {info}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
function Overview({
  projects,
  hidden,
  go,
  storage,
}: {
  projects: Project[];
  hidden: boolean;
  go: (n: number, phase?: string, recent?: boolean) => void;
  storage: () => void;
}) {
  const counts = stages.map(
    (a) => projects.filter((p) => p.phase === a).length,
  );
  const [range, period] = useState(0);
  const stats = range
    ? counts.map(
        (_, i) =>
          projects.filter(
            (p) => p.phase === stages[i] && (p.pic < 3 || !p.count),
          ).length,
      )
    : counts;
  const total = stats.reduce((a, b) => a + b);
  const colors = ["#6553f4", "#289dfa", "#48bfa1"];
  return (
    <>
      <section className={s.box}>
        <div className={s.heading}>
          <h2>Suas vendas</h2>
          <button onClick={() => go(3)}>
            Ver vendas <ArrowRightIcon size={15} />
          </button>
        </div>
        <div className={s.totals}>
          {["Hoje", "Últimos 7 dias", "Mês atual", "Este ano"].map((a, i) => (
            <div key={a}>
              <small>{a}</small>
              <strong>
                {hidden ? (
                  "••••"
                ) : (
                  <>
                    <em>R$</em>{" "}
                    {money(
                      [420, 650, results[11], results.reduce((a, b) => a + b)][
                        i
                      ],
                    )}
                  </>
                )}
              </strong>
              <small>
                <ImageIcon size={15} />
                {[20, 32, 76, volumes.reduce((a, b) => a + b)][i]} fotos
              </small>
            </div>
          ))}
        </div>
      </section>
      <section className={s.box}>
        <div className={s.heading}>
          <h2>Armazenamento</h2>
          <button onClick={storage}>
            Ver detalhes <ArrowRightIcon size={15} />
          </button>
        </div>
        <div className={s.space}>
          <div className={s.between}>
            <strong>
              64,2 <em>GB</em>
            </strong>
            <small>de 100 GB</small>
          </div>
          <div className={s.meter} />
          <small>35,8 GB disponíveis</small>
        </div>
      </section>
      <Performance hidden={hidden} />
      <section className={s.box}>
        <div className={s.heading}>
          <h2>Projetos por etapa</h2>
          <select
            aria-label="Filtrar projetos por período"
            value={range}
            onChange={(e) => period(+e.target.value)}
          >
            <option value="0">Todo o período</option>
            <option value="1">Últimos 7 dias</option>
          </select>
        </div>
        <div className={s.summary}>
          <div className={s.donut}>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              {stats.map((n, i) => (
                <circle
                  key={i}
                  cx="60"
                  cy="60"
                  r="49"
                  fill="none"
                  stroke={colors[i]}
                  style={{ strokeWidth: 16 }}
                  pathLength={100}
                  strokeDasharray={
                    Math.max(0, (n / total) * 100 - 0.6) + " 100"
                  }
                  strokeDashoffset={
                    (-stats.slice(0, i).reduce((a, b) => a + b, 0) / total) *
                    100
                  }
                />
              ))}
            </svg>
            <strong>{total}</strong>
            <small>Projetos</small>
          </div>
          <div>
            {stages.map((a, i) => (
              <button key={a} onClick={() => go(1, a, !!range)}>
                <i style={{ background: colors[i] }} />
                {i === 2 ? "Entregues" : a}
                <b>{stats[i]}</b>
              </button>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
export default function Studio() {
  const [light, theme] = useState(true),
    [recent, limit] = useState(false),
    [tab, change] = useState(0),
    [hidden, hide] = useState(false),
    [category, setCategory] = useState("Casamento"),
    [projects, save] = useState(initial),
    [target, open] = useState<Project | null>(null),
    [modal, show] = useState(""),
    [query, search] = useState(""),
    [filter, pick] = useState("Todos"),
    [list, mode] = useState(false),
    [photo, view] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  function navigate(n: number) {
    open(null);
    change(n);
    pick("Todos");
    limit(false);
    search("");
    window.scrollTo(0, 0);
  }
  function choose(p: Project) {
    navigate(1);
    open(p);
    dialog.current?.close();
  }
  function popup(title: string) {
    if (title === "Novo projeto") setCategory("Casamento");
    show(title);
    search("");
    dialog.current?.showModal();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        popup("Buscar");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const match = (p: Project) =>
    p.name.toLowerCase().includes(query.toLowerCase());
  function cards(group: Project[]) {
    return (
      <div className={s.cards} data-list={tab === 1 && list}>
        {group.map((p, i) => (
          <button key={i} onClick={() => choose(p)}>
            <div className={s.thumb}>
              <Photo i={p.pic} />
              <span data-phase={p.phase}>{p.phase}</span>
            </div>
            <div>
              <strong>{p.name}</strong>
              <small>
                {p.type} · {p.count} fotos
              </small>
            </div>
            <ChevronRightIcon />
          </button>
        ))}
      </div>
    );
  }
  function feed() {
    return (
      <div className={s.feed}>
        {events.slice(0, tab === 0 ? 3 : 5).map(({ label, id, time, Icon }) => (
          <button key={label} onClick={() => choose(initial[id])}>
            <i>
              <Icon size={17} />
            </i>
            <div>
              <strong>{label}</strong>
              <small>{initial[id].name}</small>
            </div>
            <time>{time}</time>
          </button>
        ))}
      </div>
    );
  }
  const matches = projects
    .filter(match)
    .filter((p) => !recent || p.pic < 3 || !p.count)
    .filter((p) => filter === "Todos" || filter === p.phase);
  const photos =
    target?.pic === 0 ? [0, 6, 4, 7, 8, 9] : target?.count ? [target.pic] : [];
  return (
    <div
      data-no-i18n=""
      className={s.studio + " " + publicCoverFont.variable}
      data-light={light}
    >
      {" "}
      <div className={s.shell}>
        <header>
          <div className={s.bar}>
            <button
              className={s.logo}
              onClick={() => navigate(0)}
              aria-label="Fotura"
            >
              <img src="/favicon.svg" alt="" />
              FOTURA
            </button>
            <button
              onClick={() => popup("Buscar")}
              aria-label="Buscar"
              title="Buscar"
            >
              <Icon name="search" />
            </button>
            <button
              aria-label={light ? "Tema escuro" : "Tema claro"}
              onClick={() => theme(!light)}
            >
              <Icon name={light ? "moon" : "sun"} />
            </button>
            <button
              className={s.bell}
              aria-label="Notificações"
              onClick={() => navigate(4)}
            >
              <Icon name="bell" />
            </button>
            <button
              className={s.account}
              onClick={() => popup("Meu perfil")}
              aria-label="Meu perfil"
            >
              <i>IJ</i>
              <span>Izaque & Julia</span>
              <ChevronDownIcon size={16} />
            </button>
          </div>
          <nav>
            {tabs.map((a, i) => (
              <button
                key={a}
                aria-current={i === tab ? "page" : undefined}
                onClick={() => navigate(i)}
              >
                {a}
              </button>
            ))}
            <button onClick={() => popup("Portfólio")}>Portfólio</button>
            <button onClick={() => popup("Configurações")}>
              Configurações
            </button>
          </nav>
        </header>
        <main key={target?.name || tab}>
          <div className={s.title}>
            <div>
              {target && (
                <button onClick={() => navigate(1)}>
                  <ChevronLeftIcon size={15} />
                  Projetos
                </button>
              )}
              <h1>{target?.name || (tab === 0 ? "Visão geral" : tabs[tab])}</h1>
            </div>
            {(tab === 0 || tab === 3) && (
              <button
                className={s.eye}
                aria-label={hidden ? "Mostrar valores" : "Ocultar valores"}
                title={hidden ? "Mostrar valores" : "Ocultar valores"}
                onClick={() => hide(!hidden)}
              >
                <EyeIcon size={22} />
                {hidden && <i />}
              </button>
            )}
            {tab < 2 && !target && (
              <div className={s.split}>
                <button onClick={() => popup("Novo projeto")}>
                  <PlusIcon size={17} />
                  Novo projeto
                </button>
                <button
                  aria-label="Mais opções de criação"
                  onClick={() => popup("Criar por categoria")}
                >
                  <ChevronDownIcon size={17} />
                </button>
              </div>
            )}
          </div>
          {tab === 0 ? (
            <div className={s.dashboard}>
              <Overview
                projects={projects}
                hidden={hidden}
                storage={() => popup("Armazenamento")}
                go={(n, a, restrict) => {
                  navigate(n);
                  if (a) pick(a);
                  limit(!!restrict);
                }}
              />
              <section className={s.box}>
                <div className={s.heading}>
                  <h2>Projetos recentes</h2>
                  <button onClick={() => navigate(1)}>
                    Ver todos <ArrowRightIcon size={15} />
                  </button>
                </div>
                {cards(projects.slice(0, 3))}
              </section>
              <section className={s.box}>
                <div className={s.heading}>
                  <h2>Atividade recente</h2>
                  <button onClick={() => navigate(4)}>
                    Ver tudo <ArrowRightIcon size={15} />
                  </button>
                </div>
                {feed()}
              </section>
            </div>
          ) : target ? (
            <>
              <div className={s.heading}>
                <h2>
                  {target.type} · {target.count} fotos
                </h2>
                <small>{target.phase}</small>
              </div>
              <div className={s.photos}>
                {photos.map((idx, i) => (
                  <button
                    key={idx}
                    aria-label={"Ampliar foto " + (i + 1)}
                    onClick={() => {
                      view(idx);
                      popup("Fotografia");
                    }}
                  >
                    <Photo i={idx} />
                  </button>
                ))}
              </div>
              {!photos.length && (
                <p>
                  Projeto criado nesta prévia. Nenhuma fotografia adicionada.
                </p>
              )}
            </>
          ) : tab === 1 ? (
            <>
              <div className={s.filters}>
                {["Todos", "Em seleção", "Em edição", "Entregue"].map((a) => (
                  <button
                    key={a}
                    aria-pressed={a === filter}
                    onClick={() => pick(a)}
                  >
                    {a}
                  </button>
                ))}
                <button
                  aria-label="Alternar visualização"
                  onClick={() => mode(!list)}
                >
                  {list ? <GridIcon /> : <ListIcon />}
                </button>
              </div>
              {recent && (
                <button className={s.clear} onClick={() => limit(false)}>
                  Últimos 7 dias <CloseIcon size={14} />
                </button>
              )}{" "}
              {cards(matches)}
              {!matches.length && <p>Nenhum projeto nesta etapa.</p>}
            </>
          ) : tab === 4 ? (
            feed()
          ) : (
            <div className={s.rows}>
              {(tab === 2 ? projects : initial.slice(0, 4)).map((p, i) => (
                <button key={i} onClick={() => choose(p)}>
                  <Photo i={p.pic} />
                  <div>
                    <strong>{p.name}</strong>
                    <small>{p.type}</small>
                  </div>
                  <span>
                    {tab === 2
                      ? p.phase
                      : hidden
                        ? "••••"
                        : "R$ " + money(sales[i])}
                  </span>
                  <ChevronRightIcon />
                </button>
              ))}
            </div>
          )}
          <footer>Prévia do Fotura · Dados de demonstração</footer>
        </main>
      </div>
      <dialog
        aria-label={modal}
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
        data-photo={modal === "Fotografia"}
      >
        <div>
          <div className={s.between}>
            <h2>{modal}</h2>
            <button onClick={() => dialog.current?.close()} aria-label="Fechar">
              <CloseIcon />
            </button>
          </div>
          {modal === "Buscar" ? (
            <>
              <input
                ref={(e) => {
                  e?.focus();
                }}
                aria-label="Nome do projeto"
                placeholder="Buscar pelo nome do projeto"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {cards(projects.filter(match))}
              {!projects.some(match) && <p>Nenhum resultado.</p>}
            </>
          ) : modal === "Novo projeto" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const p = {
                  name: String(fd.get("nome")).trim(),
                  type: String(fd.get("tipo")),
                  count: 0,
                  phase: "Em edição",
                  pic: 7,
                };
                if (!p.name) return;
                save([p, ...projects]);
                choose(p);
                e.currentTarget.reset();
              }}
            >
              <label>
                Nome do projeto
                <input
                  name="nome"
                  maxLength={60}
                  required
                  pattern=".*\S.*"
                  placeholder="Ex. Ana & Felipe"
                />
              </label>
              <label>
                Tipo
                <select name="tipo" defaultValue={category}>
                  {[
                    "Casamento",
                    "Editorial",
                    "Ensaio",
                    "Retrato",
                    "Evento",
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <p>
                Na prévia, o projeto fica disponível até recarregar a página.
              </p>
              <button className={s.primary}>Criar projeto</button>
            </form>
          ) : modal === "Armazenamento" ? (
            <div className={s.choices}>
              <p>64,2 GB usados de 100 GB</p>
              <div className={s.meter} />
              {initial.map((p, i) => (
                <button key={i} onClick={() => choose(p)}>
                  {p.name}
                  <span>
                    {["19,4", "4,8", "12,6", "8,4", "15,2", "3,8"][i]} GB
                  </span>
                </button>
              ))}
            </div>
          ) : modal === "Criar por categoria" ? (
            <div className={s.choices}>
              {["Casamento", "Editorial", "Ensaio", "Retrato", "Evento"].map(
                (t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setCategory(t);
                      show("Novo projeto");
                    }}
                  >
                    {t}
                    <ChevronRightIcon />
                  </button>
                ),
              )}
            </div>
          ) : modal === "Fotografia" && photo !== null ? (
            <Photo i={photo} />
          ) : modal === "Portfólio" ? (
            <>
              <h2>Izaque & Julia</h2>
              {cards(initial.slice(0, 4))}
            </>
          ) : (
            <>
              <p>Izaque & Julia · Plano Studio</p>
              <button className={s.primary} onClick={() => theme(!light)}>
                Usar tema {light ? "escuro" : "claro"}
              </button>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
