"use client";
import { useState, useRef, useEffect } from "react";
import {
  motion as M,
  AnimatePresence,
  MotionConfig,
  useReducedMotion,
} from "motion/react";
import "./demo.css";
const photos = [
  "/hero/casamento-por-do-sol.webp",
  "https://images.unsplash.com/photo-1780291116326-36096428e499?auto=format&fit=crop&w=1400&q=88",
  "https://images.unsplash.com/photo-1777312379304-e958accc0fa9?auto=format&fit=crop&w=1400&q=88",
  "https://images.unsplash.com/photo-1764593823886-6cd9af7f8a5c?auto=format&fit=crop&w=1400&q=88",
  "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1400&q=88",
  "https://images.unsplash.com/photo-1647900748342-7631ef9c9429?auto=format&fit=crop&w=1400&q=88",
  "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1400&q=88",
  "https://images.unsplash.com/photo-1760080903525-d3608e3bbe2d?auto=format&fit=crop&w=1400&q=88",
];
const tabs = ["Estúdio", "Projetos", "Clientes", "Vendas"];
const statuses = ["Em seleção", "Entregue", "Em edição"];
const initial = [
  "Marina & Rafael",
  "Clara & Felipe",
  "Isabela & João",
  "Júlia & André",
  "Laura & Miguel",
  "Helena & Pedro",
  "Bianca & Lucas",
  "Ana & Caio",
].map((name, i) => ({
  name,
  id: i,
  photo: photos[i],
  count: [682, 318, 496, 204, 728, 482, 325, 164][i],
  status: [0, 1, 2, 0, 1, 2, 1, 1][i],
  day: 18 - i * 2,
}));
type Project = (typeof initial)[number];
const money = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const icons = {
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6",
  bell: "M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM10 20q2 2 4 0",
  down: "M6 9l6 6 6-6",
  add: "M12 5v14M5 12h14",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  close: "M6 6l12 12M6 18 18 6",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",
  moon: "M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12",
};
function I({ n }: { n: keyof typeof icons }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      aria-hidden
    >
      <path d={icons[n]} />
    </svg>
  );
}
function Photo({ p }: { p: Project }) {
  return (
    <img
      src={p.photo}
      alt=""
      onError={(e) => {
        e.currentTarget.onerror = null;
        if (!e.currentTarget.src.includes("/hero/"))
          e.currentTarget.src = photos[0];
      }}
    />
  );
}
function Status({ p }: { p: Project }) {
  return <span className={"status s" + p.status}>{statuses[p.status]}</span>;
}
export default function Demo() {
  const [tab, T] = useState(0),
    [menu, U] = useState(""),
    [dark, D] = useState(false),
    [q, Q] = useState(""),
    [filter, F] = useState(-1),
    [sort, S] = useState(false),
    [period, P] = useState(0),
    [modal, A] = useState(""),
    [projects, B] = useState(initial),
    [item, H] = useState(initial[0]),
    [queue, K] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null),
    reduce = useReducedMotion();
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  const go = (i: number) => {
    T(i);
    U("");
    Q("");
    F(-1);
    S(false);
    P(0);
  };
  const open = (p: Project) => {
    H(p);
    A(p.name);
    U("");
  };
  const list = projects.filter(
    (p) =>
      p.name.toLowerCase().includes(q.toLowerCase()) &&
      (modal==="Pesquisa" || p.status === filter || filter < 0) &&
      (modal==="Pesquisa" || tab !== 3 || (p.status === 1 && (!period || p.day >= 12))),
  );
  if (sort) list.sort((a, b) => a.name.localeCompare(b.name));
  const data = list.map((p) => [
    p.name,
    p.day + " dez. 2026",
    p.id + 2,
    money((p.id + 2) * 15),
  ]);
  const search = (
    <label className="find">
      <I n="search" />
      <input
        aria-label="Buscar"
        placeholder={tab === 2 ? "Buscar cliente" : "Buscar projeto"}
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
    </label>
  );
  const order = (
    <button onClick={() => S(!sort)}>
      {sort ? "Nome A–Z" : "Mais recentes"} <I n="down" />
    </button>
  );
  const cards = (ps: Project[]) => (
    <div className="covers">
      {ps.map((p) => (
        <M.button
          layout="position"
          key={p.id}
          className="cover"
          onClick={() => open(p)}
          whileTap={{ scale: 0.985 }}
        >
          <div className="pic">
            <Photo p={p} />
            <Status p={p} />
          </div>
          <div className="caption">
            <div>
              <b>{p.name}</b>
              <small>
                {p.count} fotos · {p.day} dez. 2026
              </small>
            </div>
            <I n="arrow" />
          </div>
        </M.button>
      ))}
    </div>
  );
  const chart = (
    <section className="chart">
      <div className="line">
        <h2>Fotos entregues</h2>
        <button onClick={() => P(1 - period)}>
          {period ? "Jul – Set" : "Out – Dez"}
          <I n="down" />
        </button>
      </div>
      <div className="bars">
        {(period ? [312, 683, 405] : [594, 394, 807]).map((v, i) => (
          <div key={i}>
            <M.div
              initial={{ height: reduce ? v / 10 : 0 }}
              animate={{ height: v / 10 }}
              transition={{ duration: reduce ? 0 : 0.55 }}
            >
              <small>{v}</small>
            </M.div>
            {(period ? ["Jul", "Ago", "Set"] : ["Out", "Nov", "Dez"])[i]}
          </div>
        ))}
      </div>
    </section>
  );
  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      <div
        className={"ftdemo" + (dark ? " night" : "")}
        onKeyDown={(e) => {
          if (e.key === "Escape") U("");
        }}
        onClick={() => U("")}
      >
        <header>
          <div className="wrap">
            <div className="line top">
              <button className="logo" onClick={() => go(0)}>
                <img src="/favicon.svg" alt="" />
                FOTURA
              </button>
              <div className="tools" onClick={(e) => e.stopPropagation()}>
                <button
                  aria-label="Pesquisa"
                  onClick={() => {
                    U("");
                    Q("");
                    A("Pesquisa");
                  }}
                >
                  <I n="search" />
                </button>
                <button aria-label="Alternar tema" onClick={() => D(!dark)}>
                  <I n={dark ? "sun" : "moon"} />
                </button>
                <button
                  aria-label="Notificações"
                  onClick={() => U(menu === "avisos" ? "" : "avisos")}
                >
                  <I n="bell" />
                </button>
                <button
                  aria-label="Menu da conta"
                  onClick={() => U(menu === "conta" ? "" : "conta")}
                >
                  <span className="avatar">A</span>
                  <span className="studio">Alvor</span>
                  <I n="down" />
                </button>
                <AnimatePresence>
                  {menu && (
                    <M.aside
                      key={menu}
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                    >
                      {menu === "conta" ? (
                        <>
                          <b>Alvor Fotografia</b>
                          <small>Estúdio de demonstração</small>
                          <hr />
                          {[
                            "Meu perfil",
                            "Configurações",
                            "Ajuda e feedback",
                          ].map((t) => (
                            <button
                              key={t}
                              onClick={() => {
                                U("");
                                A(t);
                              }}
                            >
                              {t}
                            </button>
                          ))}
                        </>
                      ) : (
                        <>
                          <b>Notificações</b>
                          <button onClick={() => open(initial[2])}>
                            Preparar entrega · Isabela & João
                          </button>
                          <button onClick={() => open(initial[1])}>
                            Entrega aberta · Clara & Felipe
                          </button>
                        </>
                      )}
                    </M.aside>
                  )}
                </AnimatePresence>
              </div>
            </div>
            <nav>
              {tabs.map((t, i) => (
                <button
                  key={t}
                  aria-current={tab === i ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  {t}
                  {tab === i && <M.i layoutId="tab" />}
                </button>
              ))}
            </nav>
          </div>
        </header>
        <main className="wrap">
          <AnimatePresence mode="wait">
            <M.div
              key={tab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
            >
              <div className="line heading">
                <h1>{tabs[tab]}</h1>
                {tab < 2 ? (
                  <M.button
                    className="primary"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => A("Novo projeto")}
                  >
                    <I n="add" />
                    Novo projeto
                  </M.button>
                ) : tab === 3 ? (
                  <a
                    download="vendas-demo.csv"
                    href={
                      "data:text/csv;charset=utf-8," +
                      encodeURIComponent(
                        [
                          "Projeto;Data;Fotos;Valor",
                          ...data.map((x) => x.join(";")),
                        ].join("\n"),
                      )
                    }
                  >
                    <I n="download" />
                    Exportar CSV
                  </a>
                ) : (
                  <small>{list.length} clientes</small>
                )}
              </div>
              {tab === 0 ? (
                <>
                  <div className="line section">
                    <h2>Galerias recentes</h2>
                    <button className="link" onClick={() => go(1)}>
                      Ver todas <I n="arrow" />
                    </button>
                  </div>
                  {cards(projects.slice(0, 4))}
                  <div className="bottom">
                    <section>
                      <div className="line">
                        <h2>Fila de entregas</h2>
                        <button className="link" onClick={() => K(1 - queue)}>
                          {queue ? "Entregues" : "Em andamento"}
                          <I n="down" />
                        </button>
                      </div>
                      <M.div
                        key={queue}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                      >
                        {projects
                          .filter((p) =>
                            queue ? p.status === 1 : p.status !== 1,
                          )
                          .slice(0, 3)
                          .map((p) => (
                            <button
                              className="entry"
                              key={p.id}
                              onClick={() => open(p)}
                            >
                              <Photo p={p} />
                              <b>{p.name}</b>
                              <Status p={p} />
                            </button>
                          ))}
                      </M.div>
                    </section>
                    {chart}
                  </div>
                </>
              ) : (
                <>
                  <div className="filters">
                    {search}
                    {tab === 1 ? (
                      <select
                        aria-label="Etapa"
                        value={filter}
                        onChange={(e) => F(+e.target.value)}
                      >
                        <option value={-1}>Todas as etapas</option>
                        {statuses.map((s, i) => (
                          <option key={s} value={i}>
                            {s}
                          </option>
                        ))}
                      </select>
                    ) : tab === 3 ? (
                      <select
                        aria-label="Período"
                        value={period}
                        onChange={(e) => P(+e.target.value)}
                      >
                        <option value={0}>Dezembro</option>
                        <option value={1}>Últimos 7 dias</option>
                      </select>
                    ) : null}
                    {order}
                  </div>
                  {tab === 3 && (
                    <section className="summary">
                      {["Vendas", "Fotos extras", "Total recebido"].map(
                        (s, i) => (
                          <div key={s}>
                            <small>{s}</small>
                            <M.b
                              key={JSON.stringify(data)}
                              initial={{ opacity: 0.3, y: 5 }}
                              animate={{ opacity: 1, y: 0 }}
                            >
                              {
                                [
                                  data.length,
                                  data.reduce((a, x) => a + Number(x[2]), 0),
                                  money(
                                    data.reduce(
                                      (a, x) => a + Number(x[2]) * 15,
                                      0,
                                    ),
                                  ),
                                ][i]
                              }
                            </M.b>
                          </div>
                        ),
                      )}
                    </section>
                  )}
                  {!list.length ? (
                    <section>
                      Nenhum resultado.{" "}
                      <button onClick={() => go(tab)}>Limpar filtros</button>
                    </section>
                  ) : tab === 1 ? (
                    cards(list)
                  ) : (
                    <section className="directory">
                      <div className="row labels">
                        {(tab === 2
                          ? ["Cliente", "Projeto", "Etapa", "Fotos"]
                          : ["Projeto", "Data", "Fotos extras", "Recebido"]
                        ).map((s) => (
                          <span key={s}>{s}</span>
                        ))}
                      </div>
                      {list.map((p, i) => (
                        <M.button
                          layout="position"
                          key={p.id}
                          className="row"
                          onClick={() => open(p)}
                        >
                          <b>
                            <Photo p={p} />
                            {p.name}
                          </b>
                          <span>{tab === 2 ? "Casamento" : data[i][1]}</span>
                          {tab === 2 ? (
                            <Status p={p} />
                          ) : (
                            <span>{data[i][2]}</span>
                          )}
                          <strong>{tab === 2 ? p.count : data[i][3]}</strong>
                          <I n="arrow" />
                        </M.button>
                      ))}
                    </section>
                  )}
                </>
              )}
            </M.div>
          </AnimatePresence>
          <footer>
            Prévia interativa · Dados fictícios · Alterações temporárias
          </footer>
        </main>
        <dialog
          ref={dialog}
          onCancel={() => A("")}
          onClick={(e) => {
            if (e.target === dialog.current) A("");
          }}
        >
          {modal && (
            <M.section
              key={modal}
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
            >
              <div className="line">
                <h2>{modal}</h2>
                <button aria-label="Fechar" onClick={() => A("")}>
                  <I n="close" />
                </button>
              </div>
              {modal === "Novo projeto" ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const name = String(
                      new FormData(e.currentTarget).get("name"),
                    ).trim();
                    if (name) {
                      B([
                        { ...initial[0], id: projects.length, name, count: 0 },
                        ...projects,
                      ]);
                      A("");
                      go(1);
                    }
                  }}
                >
                  <input
                    required
                    maxLength={48}
                    placeholder="Nome do projeto"
                    name="name"
                  />
                  <button className="primary">Criar na prévia</button>
                </form>
              ) : modal === "Pesquisa" ? (
                <>
                  {search}
                  {q &&
                    list.map((p) => (
                      <button key={p.id} onClick={() => open(p)}>
                        {p.name}
                      </button>
                    ))}
                </>
              ) : modal === "Configurações" ? (
                <button onClick={() => D(!dark)}>
                  Usar tema {dark ? "claro" : "escuro"}
                </button>
              ) : modal === "Meu perfil" ? (
                "Alvor · Fotografia e vídeo"
              ) : modal === "Ajuda e feedback" ? (
                "Explore os filtros de Projetos, abra uma capa ou altere o período do gráfico no Estúdio."
              ) : (
                <>
                  <Photo p={item} />
                  <div className="line">
                    <Status p={item} />
                    {item.count} fotografias
                  </div>
                </>
              )}
            </M.section>
          )}
        </dialog>
      </div>
    </MotionConfig>
  );
}
