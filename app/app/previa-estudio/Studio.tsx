"use client";
import { useEffect, useState, useRef } from "react";
import {
  ActivityIcon,
  ArrowRightIcon,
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
  SettingsIcon,
  ShoppingBagIcon,
  UserIcon,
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
const tabs = ["Painel", "Projetos", "Clientes", "Vendas", "Atividade"];
const icons = [GridIcon, FolderIcon, UserIcon, ShoppingBagIcon, ActivityIcon];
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
const periods = [
  {
    days: ["10", "11", "12", "13", "14", "15", "16"],
    counts: [230, 412, 329, 715, 536, 865, 781],
    growth: "24,8",
    downloads: 187,
    selections: 42,
  },
  {
    days: ["17/11", "22", "27", "02/12", "07", "12", "16"],
    counts: [1020, 842, 1791, 1490, 2230, 1964, 2546],
    growth: "18,4",
    downloads: 694,
    selections: 136,
  },
];
const fmt = (n: number) => n.toLocaleString("pt-BR");
// Normalized luminance bins of the four demonstration covers.
const histograms = [
  [
    19, 6, 8, 18, 14, 14, 15, 13, 13, 12, 10, 10, 13, 11, 11, 12, 11, 11, 11,
    11, 11, 13, 11, 13, 16, 16, 20, 19, 21, 19, 20, 21, 21, 19, 19, 20, 20, 22,
    21, 21, 20, 21, 21, 23, 20, 23, 24, 21, 22, 20, 25, 23, 26, 24, 20, 23, 18,
    18, 15, 14, 14, 16, 18, 24,
  ],
  [
    12, 11, 17, 16, 11, 11, 15, 12, 12, 13, 17, 22, 26, 23, 19, 20, 10, 6, 6, 6,
    6, 6, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 3, 3, 3, 3,
    3, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
  [
    14, 20, 25, 26, 24, 22, 23, 20, 19, 19, 17, 16, 15, 15, 14, 14, 14, 13, 14,
    13, 10, 10, 9, 10, 9, 8, 8, 8, 9, 8, 7, 8, 8, 7, 7, 6, 6, 7, 6, 5, 5, 5, 5,
    5, 4, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 4, 3,
  ],
  [
    6, 8, 18, 20, 17, 20, 22, 20, 19, 18, 14, 12, 13, 13, 13, 13, 13, 13, 14,
    13, 12, 12, 11, 12, 12, 10, 11, 10, 11, 11, 11, 12, 13, 13, 13, 14, 14, 17,
    18, 20, 24, 24, 24, 26, 21, 21, 20, 20, 18, 16, 12, 10, 10, 10, 9, 6, 4, 5,
    1, 0, 0, 0, 0, 0,
  ],
];

function Histogram({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 128 30" aria-hidden="true">
      {histograms[index].map((h, i) => (
        <rect
          x={i * 2}
          y={28 - h}
          height={h}
          width={1.55}
          key={i}
          fill="currentColor"
        />
      ))}
      <path d="M0 30H128" stroke="currentColor" />
    </svg>
  );
}
function Insights() {
  const [period, set] = useState(0),
    [point, mark] = useState<number | null>(null);
  const { days, counts, growth, downloads, selections } = periods[period];
  const ys = counts.map((n) => 110 - (n / Math.max(...counts)) * 92);
  const line = ys.reduce(
    (d, y, i) =>
      i
        ? d +
          " C" +
          (i * 50 - 25) +
          " " +
          ys[i - 1] +
          " " +
          (i * 50 - 25) +
          " " +
          y +
          " " +
          i * 50 +
          " " +
          y
        : "M0 " + y,
    "",
  );
  const active = point ?? 6;
  return (
    <section className={s.chart}>
      <div className={s.between}>
        <h2>Visualizações</h2>
        <select
          aria-label="Período"
          value={period}
          onChange={(e) => {
            set(+e.target.value);
            mark(null);
          }}
        >
          <option value="0">7 dias</option>
          <option value="1">30 dias</option>
        </select>
      </div>
      <div className={s.value}>
        {fmt(point === null ? counts.reduce((a, b) => a + b) : counts[point])}
        <span>
          {point === null ? (
            <>
              <ArrowRightIcon size={13} />
              {growth}%
            </>
          ) : (
            "Dia " + days[point]
          )}
        </span>
      </div>
      <div className={s.plot} onMouseLeave={() => mark(null)}>
        <svg
          viewBox="-6 0 312 122"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fill" x2="0" y2="1">
              <stop stopColor="#9876ff" stopOpacity=".46" />
              <stop offset="1" stopColor="#704bfa" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="edge">
              <stop stopColor="#449cff" />
              <stop offset=".63" stopColor="#9974ff" />
              <stop offset="1" stopColor="#bf9eff" />
            </linearGradient>
          </defs>
          {[20, 52, 84, 116].map((y) => (
            <path
              key={y}
              d={"M0 " + y + "h300"}
              stroke="currentColor"
              strokeDasharray="2 4"
              opacity=".22"
            />
          ))}
          <path d={line + " V119 H0Z"} fill="url(#fill)" />
          <path
            d={line}
            stroke="url(#edge)"
            strokeWidth="2.6"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={"M" + active * 50 + " " + ys[active] + "V118"}
            stroke="#ab93fc"
            strokeDasharray="3 3"
          />
          <circle
            cx={active * 50}
            cy={ys[active]}
            r="4"
            fill="#fff"
            stroke="#936aff"
            strokeWidth="2.5"
          />
        </svg>
        {days.map((day, i) => (
          <button
            key={day}
            aria-label={day + ", " + counts[i] + " visualizações"}
            onFocus={() => mark(i)}
            onBlur={() => mark(null)}
            onClick={() => mark(i)}
            onMouseEnter={() => mark(i)}
          >
            {day}
          </button>
        ))}
      </div>
      <div className={s.kpis}>
        <div>
          <span>
            <DownloadIcon size={15} />
            Downloads
          </span>
          {downloads}
        </div>
        <div>
          <span>
            <CheckIcon size={15} />
            Seleções
          </span>
          {selections}
        </div>
      </div>
    </section>
  );
}
export default function Studio() {
  const [light, theme] = useState(false),
    [mini, collapse] = useState(false),
    [drawer, toggle] = useState(false),
    [tab, change] = useState(0),
    [slide, shift] = useState(0),
    [projects, save] = useState(initial),
    [target, open] = useState<Project | null>(null),
    [modal, show] = useState(""),
    [query, search] = useState(""),
    [filter, pick] = useState("Todos"),
    [list, mode] = useState(false),
    [photo, view] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  function navigate(n: number) {
    toggle(false);
    open(null);
    change(n);
    pick("Todos");
    search("");
    window.scrollTo(0, 0);
  }
  function choose(p: Project) {
    navigate(1);
    open(p);
    dialog.current?.close();
  }
  function popup(title: string) {
    toggle(false);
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
      if (e.key === "Escape") toggle(false);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const hero = initial[slide];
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
    .filter((p) => filter === "Todos" || filter === p.phase);
  const photos =
    target?.pic === 0 ? [0, 6, 4, 7, 8, 9] : target?.count ? [target.pic] : [];
  return (
    <div
      data-no-i18n=""
      className={s.studio + " " + publicCoverFont.variable}
      data-light={light}
      data-mini={mini}
      data-open={drawer}
    >
      {drawer && (
        <button
          className={s.scrim}
          aria-label="Fechar menu"
          onClick={() => toggle(false)}
        />
      )}
      <aside>
        <button
          className={s.logo}
          onClick={() => navigate(0)}
          aria-label="Fotura"
        >
          <img src="/favicon.svg" alt="" />
          <b>FOTURA</b>
        </button>
        <nav>
          <small>Estúdio</small>
          {tabs.map((label, i) => {
            const I = icons[i];
            return (
              <button
                key={i}
                aria-label={label}
                title={label}
                aria-current={tab === i ? "page" : undefined}
                onClick={() => navigate(i)}
              >
                <I size={20} />
                <span>{label}</span>
              </button>
            );
          })}
          <small>Preferências</small>
          <button aria-label="Portfólio" onClick={() => popup("Portfólio")}>
            <ImageIcon size={20} />
            <span>Portfólio</span>
          </button>
          <button
            aria-label="Configurações"
            onClick={() => popup("Configurações")}
          >
            <SettingsIcon size={20} />
            <span>Configurações</span>
          </button>
        </nav>
        <div className={s.space}>
          <div>
            <Icon name="cloud" />
            Armazenamento
          </div>
          <div className={s.meter} />
          <small>
            <b>64,2 GB</b> de 100 GB
          </small>
        </div>
        <button
          className={s.account}
          onClick={() => popup("Meu perfil")}
          aria-label="Meu perfil"
        >
          <i>IJ</i>
          <span>
            Izaque & Julia<small>Plano Studio</small>
          </span>
          <ChevronRightIcon size={16} />
        </button>
      </aside>
      <div className={s.shell}>
        <header>
          <button
            className={s.menu}
            aria-label="Menu"
            onClick={() =>
              window.innerWidth <= 960 ? toggle(!drawer) : collapse(!mini)
            }
          >
            <Icon name="panel" />
          </button>
          <button
            className={s.mobileLogo}
            aria-label="Início"
            onClick={() => navigate(0)}
          >
            <img src="/favicon.svg" alt="" />
            FOTURA
          </button>
          <div className={s.crumb}>
            Estúdio <ChevronRightIcon size={14} /> <b>{tabs[tab]}</b>
          </div>
          <button
            className={s.search}
            onClick={() => popup("Buscar")}
            aria-label="Buscar"
          >
            <Icon name="search" />
            <span>Buscar projetos</span>
            <kbd>⌘ K</kbd>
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
        </header>
        <main key={target?.name || tab}>
          <div className={s.title}>
            <div>
              {target ? (
                <button onClick={() => navigate(1)}>
                  <ChevronLeftIcon size={15} />
                  Projetos
                </button>
              ) : (
                <small>
                  {tab === 0
                    ? "Quarta-feira, 16 de dezembro"
                    : "Estúdio / Fotura"}
                </small>
              )}
              <h1>
                {target ? (
                  target.name
                ) : tab === 0 ? (
                  <>
                    Boa noite, <em>Izaque</em>
                  </>
                ) : (
                  tabs[tab]
                )}
              </h1>
            </div>
            {tab < 2 && !target && (
              <button
                className={s.primary}
                onClick={() => popup("Novo projeto")}
              >
                <PlusIcon />
                Novo projeto
              </button>
            )}
          </div>
          {tab === 0 ? (
            <div className={s.dashboard}>
              <div className={s.hero}>
                <div key={slide} className={s.back}>
                  <Photo i={hero.pic} />
                </div>
                <div className={s.hud}>
                  <Icon name="focus" />
                  Projeto em foco
                </div>
                <button
                  className={s.hist}
                  aria-label="Histograma da capa"
                  title="Histograma da capa"
                  onClick={() => popup("Histograma da capa")}
                >
                  <Histogram index={slide} />
                </button>
                <div className={s.caption}>
                  <small>
                    {hero.type} <span>/</span> {hero.count} fotos
                  </small>
                  <h2>{hero.name}</h2>
                  <button onClick={() => choose(hero)}>
                    Abrir projeto <ArrowRightIcon size={16} />
                  </button>
                </div>
                <div className={s.carousel}>
                  0{slide + 1}{" "}
                  <span>
                    <b style={{ width: (slide + 1) * 25 + "%" }} />
                  </span>
                  04
                  <button
                    aria-label="Projeto anterior"
                    onClick={() => shift((slide + 3) % 4)}
                  >
                    <ChevronLeftIcon />
                  </button>
                  <button
                    aria-label="Próximo projeto"
                    onClick={() => shift((slide + 1) % 4)}
                  >
                    <ChevronRightIcon />
                  </button>
                </div>
              </div>
              <Insights />
              <section>
                <div className={s.heading}>
                  <h2>Projetos recentes</h2>
                  <button onClick={() => navigate(1)}>
                    Ver todos <ArrowRightIcon size={15} />
                  </button>
                </div>
                {cards(projects.filter((p) => p !== hero).slice(0, 3))}
              </section>
              <section>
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
                      : ["R$ 420,00", "R$ 230,00", "R$ 780,00", "R$ 155,00"][i]}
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
                <select name="tipo">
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
          ) : modal === "Histograma da capa" ? (
            <div className={s.scope}>
              <Photo i={slide} />
              <Histogram index={slide} />
              <div className={s.between}>
                <small>Sombras</small>
                <small>Meios-tons</small>
                <small>Altas luzes</small>
              </div>
              <p>Distribuição da luminosidade na capa de {hero.name}.</p>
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
