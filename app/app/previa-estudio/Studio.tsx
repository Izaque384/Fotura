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
    "1777312379304-e958accc0fa9",
    "1647900748342-7631ef9c9429",
    "1780291116326-36096428e499",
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
    phase: "Pronta para entrega",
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
    pic: 12,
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
const tabs = ["Estúdio", "Projetos", "Clientes", "Vendas", "Atividade"];
const ready = "Pronta para entrega";
function nextStep(p: Project) {
  if (!p.count) return "Adicionar fotografias";
  if (p.phase === ready) return "Revisar entrega";
  if (p.phase === "Entregue") return "Ver galeria";
  if (p.phase === "Em seleção") return "12 fotos selecionadas";
  return p.pic === 3 ? "Seleção finalizada" : "Em edição";
}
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
export default function Studio() {
  const [light, theme] = useState(true),
    [finished, finish] = useState(false),
    [tab, change] = useState(0),
    [hidden, hide] = useState(false),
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

    search("");
    window.scrollTo(0, 0);
  }
  function choose(p: Project) {
    navigate(1);
    open(p);
  }
  function popup(title: string) {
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
          <button key={i} onClick={() => {choose(p);dialog.current?.close()}}>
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
        {(delivered
          ? [
              {
                label: "Entrega simulada",
                id: 0,
                time: "Agora",
                Icon: CheckIcon,
              },
              ...events,
            ]
          : events
        )
          .slice(0, tab === 0 ? 4 : 6)
          .map(({ label, id, time, Icon }) => (
            <button
              key={label}
              onClick={() =>
                choose(projects.find((p) => p.pic === initial[id].pic)!)
              }
            >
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
  const delivered = projects.some((p) => p.pic === 0 && p.phase === "Entregue");
  const queue = projects
    .filter((p) => (p.phase === "Entregue") === finished)
    .sort((a, b) => Number(b.phase === ready) - Number(a.phase === ready));
  const photos =
    target?.pic === 0
      ? [0, 11, 6, 4, 7, 8]
      : target?.pic === 12
        ? [12, 10]
        : target?.count
          ? [target.pic]
          : [];
  function complete() {
    if (!target || target.phase !== ready) return;
    const done = { ...target, phase: "Entregue" };
    save(projects.map((p) => (p === target ? done : p)));
    open(done);
    dialog.current?.close();
  }
  return (
    <div
      data-no-i18n=""
      className={s.studio + " " + publicCoverFont.variable}
      data-light={light}
    >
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
            <nav>
              {[0, 1, 2, 4].map((i) => (
                <button
                  key={i}
                  aria-current={tab === i ? "page" : undefined}
                  onClick={() => navigate(i)}
                >
                  {tabs[i]}
                </button>
              ))}
              <button onClick={() => popup("Portfólio")}>Portfólio</button>
              <button
                aria-current={tab === 3 ? "page" : undefined}
                onClick={() => navigate(3)}
              >
                Vendas
              </button>
            </nav>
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
              onClick={() => popup("Meu estúdio")}
              aria-label="Meu perfil"
            >
              <i>IJ</i>
              <span>Izaque & Julia</span>
              <ChevronDownIcon size={16} />
            </button>
          </div>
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
              <h1>
                {target?.name || (tab === 0 ? "Galerias recentes" : tabs[tab])}
              </h1>
            </div>
            {tab === 3 && (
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
              </div>
            )}
          </div>
          {tab === 0 ? (
            <>
              <div className={s.featured}>
                {[0, 1, 4].map((i) => {
                  const p = projects.find(
                    (item) => item.pic === initial[i].pic,
                  )!;
                  return (
                    <button key={p.pic} onClick={() => {choose(p);dialog.current?.close()}}>
                      <Photo i={p.pic} />
                      <span className={s.stage} data-phase={p.phase}>
                        {p.phase}
                      </span>
                      <div className={s.label}>
                        <strong>{p.name}</strong>
                        <small>
                          {p.type} <span>·</span> {p.count} fotos
                        </small>
                      </div>
                      <i>
                        <ArrowRightIcon size={18} />
                      </i>
                    </button>
                  );
                })}
              </div>
              <div className={s.work}>
                <section>
                  <div className={s.heading}>
                    <h2>Fila de entregas</h2>
                    <button onClick={() => navigate(1)}>
                      Todos os projetos <ArrowRightIcon size={16} />
                    </button>
                  </div>
                  <div className={s.track}>
                    {["Em andamento", "Entregues"].map((a, i) => (
                      <button
                        key={a}
                        aria-pressed={finished === !!i}
                        onClick={() => finish(!!i)}
                      >
                        {a}{" "}
                        <span>
                          {
                            projects.filter(
                              (p) => (p.phase === "Entregue") === !!i,
                            ).length
                          }
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className={s.queue}>
                    {queue.map((p, i) => (
                      <button key={i} onClick={() => {choose(p);dialog.current?.close()}}>
                        {p.count ? (
                          <Photo i={p.pic} />
                        ) : (
                          <i>
                            <ImageIcon />
                          </i>
                        )}
                        <div>
                          <strong>{p.name}</strong>
                          <small>
                            {p.count} fotos · {p.type}
                          </small>
                        </div>
                        <span>{nextStep(p)}</span>
                        <ChevronRightIcon size={17} />
                      </button>
                    ))}
                    {!queue.length && <p>Nenhum projeto nesta etapa.</p>}
                  </div>
                </section>
                <section>
                  <div className={s.heading}>
                    <h2>Atividade recente</h2>
                    <button onClick={() => navigate(4)}>
                      Ver tudo <ArrowRightIcon size={16} />
                    </button>
                  </div>
                  {feed()}
                </section>
              </div>
            </>
          ) : target ? (
            <>
              <div className={s.heading}>
                <h2>
                  {target.type} · {target.count} fotos
                </h2>
                <small>{target.phase}</small>
              </div>
              {target.count > 0 && (
                <div className={s.review}>
                  <span>
                    {target.phase === ready
                      ? "Confira a galeria antes de entregar."
                      : target.pic === 0 && delivered
                        ? "Entrega simulada. Nenhuma mensagem foi enviada."
                        : nextStep(target)}
                  </span>
                  <button onClick={() => popup("Visão do cliente")}>
                    <EyeIcon />
                    Ver como cliente
                  </button>
                  {target.phase === ready && (
                    <button
                      className={s.primary}
                      onClick={() => popup("Simular entrega")}
                    >
                      Revisar entrega <ArrowRightIcon size={16} />
                    </button>
                  )}
                </div>
              )}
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
                {["Todos", ready, "Em seleção", "Em edição", "Entregue"].map(
                  (a) => (
                    <button
                      key={a}
                      aria-pressed={a === filter}
                      onClick={() => pick(a)}
                    >
                      {a}
                    </button>
                  ),
                )}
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
                <button key={i} onClick={() => {choose(p);dialog.current?.close()}}>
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
                        : sales[i].toLocaleString("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                          })}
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
        data-proof={modal === "Visão do cliente"}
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
                dialog.current?.close();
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
          ) : modal === "Armazenamento" ? (
            <div className={s.choices}>
              <p>64,2 GB usados de 100 GB</p>
              <div className={s.meter} />
              {initial.map((p, i) => (
                <button key={i} onClick={() => {choose(p);dialog.current?.close()}}>
                  {p.name}
                  <span>
                    {["19,4", "4,8", "12,6", "8,4", "15,2", "3,8"][i]} GB
                  </span>
                </button>
              ))}
            </div>
          ) : modal === "Meu estúdio" ? (
            <div className={s.choices}>
              <p>Izaque & Julia · Plano Studio</p>
              {["Portfólio", "Armazenamento", "Configurações"].map((t) => (
                <button key={t} onClick={() => show(t)}>
                  {t}
                  <ChevronRightIcon />
                </button>
              ))}
            </div>
          ) : modal === "Visão do cliente" && target ? (
            <div className={s.proof}>
              <div>
                <Photo i={target.pic} />
                <strong>{target.name}</strong>
              </div>
              <p>
                Izaque & Julia · Amostra de {photos.length} de {target.count}{" "}
                fotos
              </p>
              <div>
                {photos.map((n) => (
                  <Photo key={n} i={n} />
                ))}
              </div>
            </div>
          ) : modal === "Simular entrega" && target ? (
            <div className={s.confirm}>
              <Photo i={target.pic} />
              <h2>{target.name}</h2>
              <p>
                {target.count} fotos · {target.type}
              </p>
              <p>
                Esta simulação atualiza apenas a prévia. Nenhum link será
                enviado ao cliente.
              </p>
              <button className={s.primary} onClick={complete}>
                Concluir simulação
              </button>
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
