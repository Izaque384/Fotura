"use client";

import { EmptyState, PanelLoading } from "./components/PanelKit";
import { useEffect, useRef, useState } from "react";
import { createClient } from "../lib/supabase-client";
import { useI18n } from "./components/I18nProvider";
import { withLocalePath } from "../lib/i18n";
import { CloseIcon, GridIcon, UserIcon, CheckIcon, ShoppingBagIcon, ActivityIcon } from "./components/FoturaIcons";
import DashboardActionCenter from "./dashboard/DashboardActionCenter";

type Entry = [string, string, string];
const projects = "/dashboard/projetos";
const settings = "/configuracoes";
const pages: Entry[] = [
  [
    "Estúdio",
    "/dashboard",
    "início painel galerias recentes fila entregas próximas ações gráficos panorama",
  ],
  [
    "Projetos e galerias",
    projects,
    "fotos pastas arquivos upload enviar imagens download compartilhar link senha validade comentários seleção entrega",
  ],
  ["Novo projeto", projects + "?novo=1", "criar galeria ensaio evento"],
  [
    "Clientes",
    "/dashboard/clientes",
    "cadastrar novo cliente contato telefone ficha etiquetas",
  ],
  ["Cadastrar cliente", "/dashboard/clientes?novo=1", "adicionar novo contato"],
  [
    "Atividade",
    "/dashboard/atividade",
    "histórico alterações seleções notificações",
  ],
  [
    "Portfólio",
    "/dashboard/portfolio",
    "site público editar publicar trabalhos redes sociais instagram whatsapp",
  ],
  [
    "Vendas",
    "/dashboard/vendas",
    "pagamentos fotos extras pedidos faturamento",
  ],
  [
    "Perfil do estúdio",
    "/perfil",
    "nome marca logo fotografia capa cor identidade abertura hero vídeo",
  ],
  ["Configurações", settings, "conta sair preferências integrações"],
  [
    "Planos e assinatura",
    settings + "?aba=planos",
    "upgrade cobrança armazenamento limites consumo cartão stripe cancelar plano",
  ],
  ["Abrir perfil e sair da conta", settings + "#conta", "logout desconectar"],
  [
    "Exportar dados e encerrar conta",
    settings + "#seguranca",
    "baixar cancelar excluir conta",
  ],
  [
    "Idioma e notificações",
    settings + "#preferencias",
    "preferências integrações push avisos",
  ],
  [
    "Segurança e conta",
    settings + "#seguranca",
    "sessões exportar dados privacidade senha encerramento excluir conta",
  ],
  ["Ajuda e feedback", "/ajuda", "suporte atendimento dúvidas"],
  [
    "Preparar o Fotura",
    "/dashboard/onboarding",
    "primeiros passos configuração inicial",
  ],
  ["Termos de uso", "/termos", "documentos contrato"],
  ["Política de privacidade", "/privacidade", "dados pessoais"],
];
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function StudioTools({
  mode,
  uid,
  count,
  read,
  close,
}: {
  mode: "search" | "alerts";
  uid: string;
  count: number;
  read: () => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { locale } = useI18n();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const search = mode === "search";
  useEffect(() => {
    const box = dialog.current!;
    box.showModal();
    if (search) box.querySelector("input")?.focus();
    return () => box.close();
  }, [search]);
  const active = !search || Boolean(query.trim());
  const [index,setIndex] = useState(-1);
  useEffect(() => {
    if (!uid || !active || items) return;
    let live = true;
    async function load() {
      const db = createClient();
      const results: Entry[] = [];
      if (search) {
        const [jobs, clients, folders] = await Promise.all([
          db
            .from("galeria_projetos")
            .select("id,nome,prova")
            .eq("user_id", uid)
            .order("atualizado_em", { ascending: false }),
          db
            .from("clientes")
            .select("id,nome,email,telefone")
            .eq("user_id", uid),
          db
            .from("galerias")
            .select("id,titulo,projeto_id,prova,etapa")
            .eq("user_id", uid),
        ]);
        if (!live) return;
        if (jobs.error || clients.error || folders.error)
          setError("Alguns resultados não puderam ser carregados.");
        for (const job of jobs.data ?? []) {
          const url = projects + "/" + job.id;
          results.push([job.nome, url, "Projeto"]);
          for (const [name, tab] of [
            ["Configurações", "configuracoes"],
            ["Atividade", "atividade"],
            ["Vendas", "vendas"],
            ["Seleção", "selecao"],
            ["Entrega", "entrega"],
          ]) {
            if (job.prova || !["selecao", "entrega"].includes(tab))
              results.push([
                name + " · " + job.nome,
                url + "?aba=" + tab,
                "Projeto",
              ]);
          }
        }
        for (const c of clients.data ?? [])
          results.push([
            c.nome,
            "/dashboard/clientes?cliente=" + c.id,
            "Cliente " + (c.email || "") + " " + (c.telefone || ""),
          ]);
        for (const g of folders.data ?? []) {
          if (!g.projeto_id) continue;
          results.push([g.titulo, projects + "/" + g.projeto_id, "Galeria"]);
          results.push([
            "Enviar fotos · " + g.titulo,
            "/upload?galeria=" + g.id + "&projeto=" + g.projeto_id,
            "Upload",
          ]);
          if (
            g.prova &&
            ["selecao_finalizada", "preparando_entrega", "entrega"].includes(
              g.etapa,
            )
          )
            results.push([
              "Entrega · " + g.titulo,
              "/dashboard/entrega/" + g.id,
              "Galeria",
            ]);
        }
      } else {
        const [history, folders] = await Promise.all([
          db
            .from("atividade_auditoria")
            .select("acao,detalhes,criado_em")
            .order("criado_em", { ascending: false })
            .limit(3),
          db.from("galerias").select("id,titulo,projeto_id").eq("user_id", uid),
        ]);
        if (history.error || folders.error) throw Error();
        const list = folders.data ?? [];
        if (list.length) {
          const selections = await db
            .from("selecoes")
            .select("galeria,atualizado_em,fotos")
            .in(
              "galeria",
              list.map((g) => g.id),
            )
            .eq("finalizada", true)
            .order("atualizado_em", { ascending: false })
            .limit(5);
          if (selections.error) throw Error();
          for (const row of selections.data ?? []) {
            const g = list.find((f) => f.id === row.galeria);
            if (g)
              results.push([
                "Seleção concluída · " + g.titulo,
                g.projeto_id
                  ? projects + "/" + g.projeto_id + "?aba=selecao"
                  : projects,
                (row.fotos?.length ?? 0) +
                  " fotos · " +
                  new Date(row.atualizado_em).toLocaleDateString("pt-BR"),
              ]);
          }
        }
        for (const event of history.data ?? []) {
          if (
            event.acao === "selecao_finalizada" &&
            list.length &&
            results.some((item) => item[0].startsWith("Seleção concluída"))
          )
            continue;
          const label = String(event.acao)
            .replaceAll("_", " ")
            .replace("excluida", "excluída")
            .replace("selecao", "seleção");
          results.push([
            event.detalhes?.titulo || event.detalhes?.nome || "Estúdio",
            "/dashboard/atividade",
            label.charAt(0).toUpperCase() +
              label.slice(1) +
              " · " +
              new Date(event.criado_em).toLocaleDateString("pt-BR"),
          ]);
        }
      }
      if (live) setItems(results);
    }
    load().catch(() => {
      if (live) setError("Não foi possível carregar os dados agora.");
    });
    return () => {
      live = false;
    };
  }, [uid, search, active, items]);
  async function marcarNotificacoesComoLidas() {
    if (!uid) return;
    const { error } = await createClient()
      .from("perfis")
      .upsert({ id: uid, notif_visto_em: new Date().toISOString() });
    if (error) setError("Não foi possível marcar as notificações como lidas.");
    else read();
  }
  const words = normalize(query.trim()).split(/\s+/);
  const entries: Entry[] = search
    ? [...pages, ...(items ?? [])]
    : (items ?? []);

  const filtered = search
    ? entries.filter(
        (e) =>
          active &&
          words.every((w) => normalize(e.join(" ")).includes(w)),
      )
    : entries;
  if (search && query.trim()) {
    const term = normalize(query.trim());
    function rank([title]: Entry) {
      const name = normalize(title);
      return name === term ? 0 : name.startsWith(term) ? 1 : name.includes(term) ? 2 : 3;
    }
    filtered.sort((a, b) => rank(a) - rank(b));
  }
  const [shown, show] = useState(30);
  function step(delta:number) {
    if(!filtered.length)return;
    const next = index < 0 ? (delta > 0 ? 0 : filtered.length-1) : (index + delta + filtered.length) % filtered.length;
    setIndex(next);
    show(n=>Math.max(n,next+1));
    requestAnimationFrame(()=>document.getElementById("match-"+next)?.scrollIntoView({block:"nearest"}));
  }
  return (
    <dialog
      ref={dialog}
      className="sn-dialog"
      data-search={search}
      aria-label={search ? "Pesquisar no Fotura" : "Notificações"}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="sn-content">
        {search ? (
          <div className="find-line">
            <input type="text" inputMode="search" aria-label="Busca geral" placeholder="Buscar projetos e clientes…" value={query}
              onChange={e=>{setQuery(e.target.value);show(30);setIndex(-1)}}
              onKeyDown={e=>{
                if(e.nativeEvent.isComposing)return;
                if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();step(e.key==="ArrowDown"?1:-1)}
                if(e.key==="Enter"&&active)document.getElementById("match-"+Math.max(0,index))?.click();
              }}/>
            <kbd>Esc</kbd>
            <button aria-label="Fechar" onClick={close}><CloseIcon size={18}/></button>
          </div>
        ) : (
          <>
            <div className="sn-title"><strong>Notificações</strong><button aria-label="Fechar" onClick={close}><CloseIcon size={18}/></button></div>
            <DashboardActionCenter notifications onNavigate={close} />
            <div className="sn-title">
              <strong>Atividade recente</strong>
              <button disabled={!count} onClick={marcarNotificacoesComoLidas}>
                {count ? "Marcar como lidas" : "Tudo lido"}
              </button>
            </div>
          </>
        )}
        {search&&!active&&<p>Digite o nome de um projeto ou cliente. Use ↑ e ↓ para navegar e Enter para abrir.</p>}
        {active && error && <p role="alert">{error}</p>}
        {active && !items && !error && <PanelLoading label="Carregando…"/>}
        {active && items && !filtered.length && (
          <EmptyState kind={search?"search":"activity"} title={search?"Nenhum resultado encontrado.":"Nenhuma atividade recente."} description={search?"Tente outro nome ou termo.":"As novidades do estúdio aparecerão aqui."}/>
        )}
        {filtered.slice(0, shown).map(([name, path, detail], i) => (
          <a
            key={path + i}
            className="sn-result" id={search?"match-"+i:undefined} data-current={search&&index===i}
            href={withLocalePath(path, locale)}
          >
            <span className="sn-kind">{/cliente/i.test(detail) && search ? <UserIcon/> : /pix|venda|pagamento/i.test(name) ? <ShoppingBagIcon/> : /seleção|finaliz/i.test(name)? <CheckIcon/> : /galeria|projeto|foto/i.test(name+" "+detail)? <GridIcon/> : <ActivityIcon/>}</span>
            <span>{name}{" "}
            <small>
              {search
                ? pages.some((e) => e[1] === path)
                  ? "Página"
                  : detail.split(" ")[0]
                : detail.replaceAll(" · ", "\u00a0·\u00a0")}
            </small></span>
          </a>
        ))}
        {filtered.length > shown && (
          <button onClick={() => show((n) => n + 30)}>
            Mostrar mais resultados
          </button>
        )}
        {!search && (
          <a
            className="sn-result"
            href={withLocalePath("/dashboard/atividade", locale)}
          >
            Ver histórico completo →
          </a>
        )}
      </div>
    </dialog>
  );
}
