"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { publicCoverFont } from "../components/PublicProjectHero";
import {
  ArrowRightIcon,
  ChevronRightIcon,
  ImageIcon,
  CheckIcon,
  UserIcon,
} from "../components/FoturaIcons";
import {
  estadoProjetoGrafico,
  type ProjetoGrafico,
  type PastaGrafico,
} from "../../lib/dashboard-chart-data";
import { createClient } from "../../lib/supabase-client";
import { useI18n } from "../components/I18nProvider";
import { withLocalePath } from "../../lib/i18n";
import s from "./delivery-board.module.css";
type Project = ProjetoGrafico & {
  nome: string;
  capaUrl?: string;
  atualizadoEm: string | null;
};
type Folder = PastaGrafico & { capaUrl?: string; count?: number };
const labels = {
  entregue: "Entregue",
  aguardando: "Em seleção",
  selecao: "Seleção finalizada",
  preparando: "Preparando entrega",
  andamento: "Em andamento",
  sem_pastas: "Sem galerias",
};
const actions = {
  ...labels,
  entregue: "Ver galeria",
  aguardando: "Aguardando cliente",
  selecao: "Preparar entrega",
  preparando: "Revisar entrega",
  sem_pastas: "Criar galeria",
};
type EventRow = {
  acao: string;
  entidade: string;
  entidade_id: string | null;
  criado_em: string;
  detalhes?: { nome?: string; titulo?: string };
};
const eventTitles: Record<string, string> = {
  galeria_criada: "Galeria criada",
  galeria_atualizada: "Galeria atualizada",
  galeria_excluida: "Galeria excluída",
  cliente_criado: "Cliente cadastrado",
  cliente_atualizado: "Cliente atualizado",
  cliente_excluido: "Cliente excluído",
  selecao_finalizada: "Seleção finalizada",
};
function Picture({ url, onWide }: { url?: string; onWide?: () => void }) {
  return (
    <span className={s.photo}>
      <ImageIcon size={25} />
      {url && (
        <img
          src={url}
          onLoad={({ currentTarget }) => {
            if (currentTarget.naturalWidth > currentTarget.naturalHeight) onWide?.();
          }}
          alt=""
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
        />
      )}
    </span>
  );
}
export default function StudioDelivery({
  projects,
  folders,
  selections,
}: {
  projects: Project[];
  folders: Folder[];
  selections: Record<string, { finalizada: boolean; fotos: string[] }>;
}) {
  const router = useRouter(),
    { locale, t } = useI18n();
  const [finished, select] = useState(false);
  const [wide, setWide] = useState<Record<string, boolean>>({});
  const [events, setEvents] = useState<EventRow[] | null>(null),
    [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    async function load() {
      const db = createClient();
      const { data, error } = await db
        .from("atividade_auditoria")
        .select("acao,entidade,entidade_id,detalhes,criado_em")
        .order("criado_em", { ascending: false })
        .limit(4);
      if (!active) return;
      if (error) fail(true);
      else setEvents((data ?? []) as EventRow[]);
    }
    load().catch(() => {
      if (active) fail(true);
    });
    return () => {
      active = false;
    };
  }, []);
  function go(path: string) {
    router.push(withLocalePath(path, locale));
  }
  const grouped = new Map<string, Folder[]>();
  for (const f of folders)
    if (f.projetoId) {
      const list = grouped.get(f.projetoId) ?? [];
      list.push(f);
      grouped.set(f.projetoId, list);
    }
  const recent = projects.map((p) => {
    const group = grouped.get(p.id) ?? [];
    const state = estadoProjetoGrafico(p, group, selections);
    const count =
      group.length && group.every((g) => g.count != null)
        ? group.reduce((n, g) => n + (g.count ?? 0), 0)
        : null;
    const selected = group.reduce(
      (n, g) => n + (selections[g.id]?.fotos.length ?? 0),
      0,
    );
    const date = p.atualizadoEm || p.criadoEm;
    const updated = date
      ? new Date(date).toLocaleDateString(locale === "pt" ? "pt-BR" : locale, {
          day: "2-digit",
          month: "short",
        })
      : "";
    const quantity =
      count === null
        ? group.length + " " + t(group.length === 1 ? "galeria" : "galerias")
        : count + " " + t(count === 1 ? "foto" : "fotos");
    const text =
      state === "aguardando" && selected
        ? selected +
          " " +
          t(selected === 1 ? "foto selecionada" : "fotos selecionadas")
        : t(actions[state]);
    return {
      ...p,
      state,
      count,
      quantity,
      updated,
      text,
      group,
      path: "/dashboard/projetos/" + p.id,
    };
  });
  // Keep the most recent covers that fit in four portrait slots.
  let remaining = 4;
  const featured = recent.slice(0, 4).filter(({ id }) => {
    const span = wide[id] ? 2 : 1;
    if (span > remaining) return false;
    remaining -= span;
    return true;
  });
  const done = recent.filter((p) => p.state === "entregue").length;
  const queue = recent.filter((p) => (p.state === "entregue") === finished);
  function activityPath(e: EventRow) {
    if (e.entidade === "cliente" && e.acao !== "cliente_excluido")
      return "/dashboard/clientes";
    const folder = folders.find((g) => g.id === e.entidade_id);
    return folder?.projetoId
      ? "/dashboard/projetos/" + folder.projetoId
      : "/dashboard/atividade";
  }
  return (
    <div className={s.board + " " + publicCoverFont.variable}>
      {recent.length ? (
        <section
          className={s.featured}
          aria-label={t("Projetos recentes")}
        >
          {featured.map((p) => (
            <button
              key={p.id}
              data-wide={!!wide[p.id]}
              onClick={() => go(p.path)}
              aria-label={t("Abrir projeto") + " " + p.nome}
            >
              <Picture url={p.capaUrl} onWide={() =>
                setWide((prev) => prev[p.id] ? prev : { ...prev, [p.id]: true })
              } />
              <span className={s.stage} data-state={p.state}>
                {t(labels[p.state])}
              </span>
              <div className={s.label}>
                <strong>{p.nome}</strong>
                <small>
                  {p.quantity}
                  {p.updated && " · " + t("Atualizado em") + " " + p.updated}
                </small>
              </div>
              <i>
                <ArrowRightIcon />
              </i>
            </button>
          ))}
        </section>
      ) : (
        <p className="studio-empty">Nenhum projeto criado ainda.</p>
      )}
      <div className={s.work}>
        <section>
          <div className={s.heading}>
            <h2>Fila de entregas</h2>
            <button onClick={() => go("/dashboard/projetos")}>
              Todos os projetos <ArrowRightIcon size={16} />
            </button>
          </div>
          <div className={s.track}>
            {["Em andamento", "Entregues"].map((title, i) => (
              <button
                key={title}
                aria-pressed={finished === !!i}
                onClick={() => select(!!i)}
              >
                {t(title)} <span>{i ? done : recent.length - done}</span>
              </button>
            ))}
          </div>
          <div data-studio-list="" className={s.queue}>
            {queue.slice(0, 3).map((p) => (
              <button
                key={p.id}
                onClick={() =>
                  go(
                    p.path +
                      (p.state === "preparando" || p.state === "selecao"
                        ? "?aba=entrega"
                        : ""),
                  )
                }
              >
                <Picture url={p.capaUrl} />
                <div>
                  <strong>{p.nome}</strong>
                  <small>
                    {p.count !== null && `${p.quantity} · `}
                    {p.group.length}{" "}
                    {t(p.group.length === 1 ? "galeria" : "galerias")}
                  </small>
                </div>
                <span>{p.text}</span>
                <ChevronRightIcon size={17} />
              </button>
            ))}
            {!queue.length && (
              <p>
                {finished
                  ? "Nenhum projeto entregue."
                  : "Nenhum projeto em andamento."}
              </p>
            )}
          </div>
        </section>
        <section>
          <div className={s.heading}>
            <h2>Atividade recente</h2>
            <button onClick={() => go("/dashboard/atividade")}>
              Ver tudo <ArrowRightIcon size={16} />
            </button>
          </div>
          <div data-studio-list="" className={s.feed}>
            {failed ? (
              <p role="alert">Não foi possível carregar o histórico.</p>
            ) : !events ? (
              <p role="status">Carregando atividades…</p>
            ) : !events.length ? (
              <p>Nenhuma atividade recente.</p>
            ) : (
              events.map((e, i) => {
                const Icon =
                  e.entidade === "cliente"
                    ? UserIcon
                    : e.entidade === "selecao"
                      ? CheckIcon
                      : ImageIcon;
                return (
                  <button key={i} onClick={() => go(activityPath(e))}>
                    <i>
                      <Icon size={17} />
                    </i>
                    <div>
                      <strong>{t(eventTitles[e.acao] ?? "Atividade")}</strong>
                      <small>
                        {e.detalhes?.titulo || e.detalhes?.nome || t("Estúdio")}
                      </small>
                    </div>
                    <time dateTime={e.criado_em}>
                      {new Date(e.criado_em).toLocaleDateString(
                        locale === "pt" ? "pt-BR" : locale,
                        { day: "numeric", month: "short" },
                      )}
                    </time>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
