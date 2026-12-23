"use client";
import { EmptyState, PanelLoading } from "../components/PanelKit";
import { usePendingPix, pendingSalesPath } from "./usePendingPix";
import { diasAteDataCalendario } from "../../lib/date-only";
import { activityFeed, clientActions, type Activity as EventRow } from "./activity-feed";
import { eventTime, resumoFotosProjeto } from "./presentation";
import { StatusPill } from "../components/PanelKit";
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
type Folder = PastaGrafico & { titulo: string; linkAte:string|null; capaUrl?: string; count?: number };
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
const eventTitles: Record<string, string> = {
  ...clientActions,
  galeria_criada: "Galeria criada",
  galeria_atualizada: "Galeria atualizada",
  galeria_excluida: "Galeria excluída",
  cliente_criado: "Cliente cadastrado",
  cliente_atualizado: "Cliente atualizado",
  cliente_excluido: "Cliente excluído",
  selecao_finalizada: "Seleção finalizada",
};
function Picture({ url,reserva,priority=false }: { priority?:boolean; url?: string;reserva?:string }) {
  return (
    <span className={s.photo}>
      <ImageIcon size={25} />
      {url && (
        <img
          src={url}
          loading={priority?"eager":"lazy"} fetchPriority={priority?"high":"auto"} decoding="async"
          alt=""
          onError={(e) => {
            if(reserva&&e.currentTarget.getAttribute("src")!==reserva)e.currentTarget.src=reserva;else e.currentTarget.hidden = true;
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
  children,
}: {
  children?: React.ReactNode;
  projects: Project[];
  folders: Folder[];
  selections: Record<string, { finalizada: boolean; fotos: string[]; comentarios:Record<string,string> }>;
}) {
  const router = useRouter(),
    { locale, t } = useI18n();
  const pixLabel=usePendingPix();
  const [expanded, expand] = useState(false);
  const [finished, select] = useState(false);
  const [events, setEvents] = useState<EventRow[] | null>(null),
    [partial,setPartial]=useState(false),
    [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    async function load() {
      const db = createClient();
      const result=await activityFeed(db,4);
      if (!active) return;
      setEvents(result.items);
      setPartial(result.partial);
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
  function pendingInfo(folder:Folder) {
    const selection = selections[folder.id];
    const comments = Object.values(selection?.comentarios ?? {}).filter(x=>x?.trim()).length;
    const days = diasAteDataCalendario(folder.linkAte);
    const deadline = days !== null && days >= 0 && days <= 7
      ? days===0 ? "Link vence hoje" : `Link vence em ${days} dia${days===1?"":"s"}` : "";
    const summary = selection
      ? `${selection.fotos.length} escolhida${selection.fotos.length===1?"":"s"}, ${comments} comentário${comments===1?"":"s"}`
      : "Aguardando primeira interação do cliente";
    return <>{summary}{deadline && <span style={{display:"block"}}>{deadline}</span>}</>;
  }
  const pending = (f:Folder) => f.etapa==="prova" && !selections[f.id]?.finalizada;
  const projectIds = new Set(projects.map(p=>p.id));
  const standalone = folders.filter(f=>pending(f) && (!f.projetoId || !projectIds.has(f.projetoId)));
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
    const { count, unit } = resumoFotosProjeto(group);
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
        : count + " " + t(unit);
    const pix=pixLabel(group);
    const text = pix ? "Ver vendas" : t(actions[state]);
    return {
      ...p, pix,
      state,
      count,
      quantity,
      updated,
      text,
      group,
      path: pix ? pendingSalesPath : "/dashboard/projetos/" + p.id,
    };
  });
  const featured = recent.slice(0, 3);
  const done = recent.filter((p) => p.state === "entregue").length;
  const queue = recent.filter((p) => (p.state === "entregue") === finished)
    .sort((a,b)=> Number(Boolean(b.pix))-Number(Boolean(a.pix)) || Number(b.group.some(pending))-Number(a.group.some(pending)));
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
          {featured.map((p,index) => (
            <button
              key={p.id}
              onClick={() => go(p.path)}
              aria-label={(p.pix || t("Abrir projeto")) + " " + p.nome}
            >
              <Picture priority={index<3} url={p.capaUrl} reserva={folders.find(f=>f.projetoId===p.id&&f.capaUrl&&f.capaUrl!==p.capaUrl)?.capaUrl}/>
              <StatusPill className={s.stage} status={p.pix?"Pendente":labels[p.state]}>{p.pix||t(labels[p.state])}</StatusPill>
              <div className={s.label}>
                <strong>{p.nome}</strong>
                <small>
                  {p.quantity}
                  {p.updated && <span style={{display:"block"}}>{t("Atualizado em")+" "+p.updated}</span>}
                </small>
              </div>
              <i>
                <ArrowRightIcon />
              </i>
            </button>
          ))}
        </section>
      ) : (
        <EmptyState kind="projects" title="Nenhum projeto criado ainda." description="Crie um projeto para acompanhar as entregas."/>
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
                onClick={() => {select(!!i); expand(false)}}
              >
                {t(title)} <span>{i ? done : recent.length - done + standalone.length}</span>
              </button>
            ))}
          </div>
          <div data-studio-list="" className={s.queue}>
            {queue.slice(0, expanded ? queue.length : 3).map((p) => (
              <button
                key={p.id}
                onClick={() =>
                  go(
                    p.pix ? pendingSalesPath : p.path +
                      (p.state === "preparando" || p.state === "selecao"
                        ? "?aba=entrega"
                        : ""),
                  )
                }
              >
                <Picture url={p.capaUrl} reserva={folders.find(f=>f.projetoId===p.id&&f.capaUrl&&f.capaUrl!==p.capaUrl)?.capaUrl}/>
                <div>
                  <strong>{p.nome}</strong>
                  <small>
                    {p.count !== null && <span style={{display:"block"}}>{p.quantity}</span>}
                    {`${p.group.length} ${t(p.group.length === 1 ? "galeria" : "galerias")}`}
                  </small>
                  {p.pix && <small className={s.pending}>{p.pix}</small>}
                  {!p.pix && p.group.filter(pending).map(folder=><small className={s.pending} key={folder.id}>
                    {folder.titulo!==p.nome && <span style={{display:"block"}}>{folder.titulo}</span>}{pendingInfo(folder)}
                  </small>)}
                </div>
                <span>{p.text}</span>
                <ChevronRightIcon size={17} />
              </button>
            ))}
            {!finished && standalone.map(folder=><button key={folder.id} onClick={()=>go(pixLabel([folder])?pendingSalesPath:"/dashboard/selecoes?galeria="+encodeURIComponent(folder.id))}>
              <Picture url={folder.capaUrl}/><div><strong>{folder.titulo}</strong><small className={s.pending}>{pixLabel([folder])||pendingInfo(folder)}</small></div>
              <ChevronRightIcon size={17}/>
            </button>)}
            {!queue.length && (finished || !standalone.length) && (
              <p>
                {finished
                  ? "Nenhum projeto entregue."
                  : "Nenhum projeto em andamento."}
              </p>
            )}
          </div>
          {queue.length>3 && <button aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?"Mostrar menos":"Mostrar mais"}</button>}
          {children}
        </section>
        <section>
          <div className={s.heading}>
            <h2>Atividade recente</h2>
            <button onClick={() => go("/dashboard/atividade")}>
              Ver tudo <ArrowRightIcon size={16} />
            </button>
          </div>
          <div data-studio-list="" className={s.feed}>
            {partial&&<p role="status">Parte da atividade está indisponível.</p>}
            {failed ? (
              <p role="alert">Não foi possível carregar o histórico.</p>
            ) : !events ? (
              <PanelLoading label="Carregando atividades…"/>
            ) : !events.length ? (
              <EmptyState kind="activity" title="Nenhuma atividade recente." description="As ações dos clientes aparecerão aqui."/>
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
                      )}<span style={{display:"block",whiteSpace:"nowrap"}}>{eventTime(e.criado_em)}</span>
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
