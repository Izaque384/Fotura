"use client";

import { galleryStage } from "../../lib/delivery-state";
import { PAGE_SIZE, SummaryPager } from "./SummaryPager";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase-client";
import { registrarEventoProduto } from "../../lib/product-analytics";

type Acao = {
  id: string;
  titulo: string;
  descricao: string;
  botao: string;
  rota: string;
  tom: "purple" | "blue" | "amber" | "green";
};

type UsageResponse = {
  plano?: { codigo?: string; nome?: string };
  limites?: { armazenamento?: { usadoGb?: number; limiteGb?: number | null } };
};

type GaleriaResumo = {
  id: string;
  titulo: string;
  etapa: string;
  link_ate: string | null;
};

export default function DashboardActionCenter({notifications=false,onNavigate,waiting=false}:{waiting?:boolean;notifications?:boolean;onNavigate?:()=>void}={}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [page, setPage] = useState(0);
  const [acoes, setAcoes] = useState<Acao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [plano, setPlano] = useState<string | null>(null);
  const [storagePercent, setStoragePercent] = useState<number | null>(null);
  const upgradeVisto = useRef(false);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      const { data: auth } = await supabase.auth.getSession();
      const session = auth.session;
      if (!session) return;

      if(!notifications) registrarEventoProduto("dashboard_view", {
        token: session.access_token,
        rota: "/dashboard",
      });

      const userId = session.user.id;
      try {
        const [{ data: galerias }, { data: projetos }, { data: vendas }, { data: perfil }, usageRes] = await Promise.all([
          supabase
            .from("galerias")
            .select("id,titulo,etapa,link_ate,entrega_publicada_em")
            .eq("user_id", userId),
          supabase
            .from("galeria_projetos")
            .select("id")
            .eq("user_id", userId),
          supabase
            .from("vendas_fotos")
            .select("id,status,criado_em")
            .eq("fotografo_id", userId)
            .eq("status", "pendente")
            .limit(50),
          supabase
            .from("perfis")
            .select("nome_estudio")
            .eq("id", userId)
            .maybeSingle(),
          fetch("/api/billing/usage", {
            headers: { Authorization: `Bearer ${session.access_token}` },
            cache: "no-store",
          }),
        ]);
        if (!ativo) return;

        const lista = (galerias ?? []).map(g => ({...g, etapa: galleryStage(g)})) as GaleriaResumo[];
        const ids = lista.map((g) => g.id);
        let finalizadasPorSelecao = new Set<string>();
        if (ids.length) {
          const { data: selecoes } = await supabase
            .from("selecoes")
            .select("galeria,finalizada")
            .in("galeria", ids)
            .eq("finalizada", true);
          finalizadasPorSelecao = new Set((selecoes ?? []).map((s) => String(s.galeria)));
        }
        if (!ativo) return;

        const finalizadas = lista.filter(
          (g) =>
            g.etapa === "selecao_finalizada" ||
            (finalizadasPorSelecao.has(g.id) && !["preparando_entrega", "entrega"].includes(g.etapa)),
        );
        const preparando = lista.filter((g) => g.etapa === "preparando_entrega");
        const agora = Date.now();
        const limite = agora + 7 * 86_400_000;
        const expirando = lista.filter((g) => {
          if (!g.link_ate) return false;
          const expira = new Date(`${g.link_ate}T23:59:59`).getTime();
          return expira > agora && expira <= limite;
        });
        const pendentes = vendas?.length ?? 0;

        const proximas: Acao[] = [];
        const perfilConfigurado = Boolean((perfil?.nome_estudio as string | null)?.trim());
        if (!perfilConfigurado) {
          proximas.push({
            id: "configurar-identidade",
            titulo: "Configure a identidade do seu estúdio",
            descricao: "Defina nome, logo, cor e hero antes de compartilhar seu primeiro projeto.",
            botao: "Configurar perfil",
            rota: "/perfil",
            tom: "purple",
          });
        }
        if ((projetos?.length ?? 0) === 0) {
          proximas.push({
            id: "primeiro-projeto",
            titulo: "Crie seu primeiro projeto",
            descricao: "Crie o trabalho, adicione suas galerias de fotos e compartilhe um único link com o cliente.",
            botao: "Criar projeto",
            rota: "/dashboard/projetos?novo=1",
            tom: "blue",
          });
        }
        if (finalizadas.length) {
          proximas.push({
            id: "selecoes-finalizadas",
            titulo: `Preparar ${finalizadas.length} entrega${finalizadas.length === 1 ? "" : "s"}`,
            descricao: `${finalizadas.length} ${finalizadas.length === 1 ? "seleção" : "seleções"} concluída${finalizadas.length === 1 ? "" : "s"} aguardando os arquivos finais.`,
            botao: finalizadas.length === 1 ? "Abrir projetos" : "Ver projetos",
            rota: "/dashboard/projetos",
            tom: "purple",
          });
        }
        if (preparando.length) {
          proximas.push({
            id: "entregas",
            titulo: `Finalizar ${preparando.length} entrega${preparando.length === 1 ? "" : "s"} em preparação`,
            descricao: "A etapa final já foi iniciada, mas ainda falta publicar a entrega.",
            botao: "Continuar entrega",
            rota: "/dashboard/projetos",
            tom: "blue",
          });
        }
        if (expirando.length) {
          proximas.push({
            id: "expirando",
            titulo: `Revisar validade de ${expirando.length} galeria${expirando.length === 1 ? "" : "s"}`,
            descricao: `${expirando.length} link${expirando.length === 1 ? "" : "s"} vence${expirando.length === 1 ? "" : "m"} em até 7 dias.`,
            botao: "Revisar projetos",
            rota: "/dashboard/projetos",
            tom: "amber",
          });
        }
        if (pendentes) {
          proximas.push({
            id: "pagamentos",
            titulo: `Acompanhar ${pendentes} pagamento${pendentes === 1 ? "" : "s"} pendente${pendentes === 1 ? "" : "s"}`,
            descricao: "Há compras de fotos extras que ainda precisam de confirmação.",
            botao: "Ver vendas",
            rota: "/dashboard/vendas?filtro=pendente",
            tom: "green",
          });
        }

        if (usageRes.ok) {
          const usage = await usageRes.json() as UsageResponse;
          const codigo = usage.plano?.codigo ?? null;
          const armazenamento = usage.limites?.armazenamento;
          const usado = Number(armazenamento?.usadoGb ?? 0);
          const maximo = armazenamento?.limiteGb ?? null;
          const percentual = maximo && maximo > 0
            ? Math.min(100, Math.round((usado / maximo) * 100))
            : null;
          setPlano(codigo);
          setStoragePercent(percentual);

          if (
            !notifications && codigo === "gratis" &&
            percentual !== null &&
            percentual >= 50 &&
            !upgradeVisto.current
          ) {
            upgradeVisto.current = true;
            registrarEventoProduto("upgrade_prompt_view", {
              token: session.access_token,
              rota: "/dashboard",
              detalhes: {
                plano: "gratis",
                armazenamento_percentual: percentual,
                origem: "action_center",
              },
            });
          }
        }

        setAcoes(proximas);
        setPage(0);
      } catch {
        // O centro de ações é auxiliar; o restante do painel continua disponível.
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => { ativo = false; };
  }, [supabase,notifications]);

  async function abrir(acao: Acao) {
    onNavigate?.();
    router.push(acao.rota);
  }

  async function upgrade() {
    const { data } = await supabase.auth.getSession();
    registrarEventoProduto("upgrade_prompt_clicked", {
      token: data.session?.access_token,
      rota: "/dashboard",
      detalhes: {
        plano: plano ?? "gratis",
        armazenamento_percentual: storagePercent ?? 0,
        origem: "action_center",
      },
    });
    router.push("/configuracoes?aba=planos");
  }

  const mostrarUpgrade = !notifications && plano === "gratis" && storagePercent !== null && storagePercent >= 50;

  // No sininho, carregando mostra o esqueleto em vez de painel em branco
  // (item 4 da reanálise do Estúdio, 2026-12-26). Sem pendências, o estado
  // vazio abaixo já cobre o sininho também.
  if (notifications && carregando) return (
    <section className="studio-actions" aria-label="Próximas ações">
      <div className="studio-actions-loading" role="status" aria-label="Carregando ações"/>
    </section>
  );
  if (waiting && !carregando && !acoes.length && !mostrarUpgrade) return null;
  return (
    <section className="studio-actions" aria-label="Próximas ações">
      <div className="studio-heading">
        <h2>Próximas ações</h2>
        {!carregando && <span>{acoes.length}</span>}
      </div>

      {carregando ? (
        <div className="studio-actions-loading" role="status" aria-label="Carregando ações"/>
      ) : (
        <>
          <div className="studio-actions-grid">
            {acoes.length === 0 ? waiting ? null : (
              <div className="studio-actions-clear">
                <strong>Nenhuma pendência importante agora.</strong>
                <span>Seus projetos, seleções e vendas estão sem ações urgentes.</span>
              </div>
            ) : acoes.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((acao) => (
              <article className={`studio-task ${acao.tom}`} key={acao.id}>
                <div className="studio-task-copy">
                  <strong>{acao.titulo}</strong>
                  <p>{acao.descricao}</p>
                </div>
                <button type="button" onClick={() => void abrir(acao)}>{acao.botao} →</button>
              </article>
            ))}
          </div>

          <SummaryPager label="Próximas ações" total={acoes.length + Number(mostrarUpgrade)} page={page} change={setPage} />
          {mostrarUpgrade && (page + 1) * PAGE_SIZE > acoes.length && (
            <div className="studio-upgrade">
              <div>
                <span>PLANO GRÁTIS</span>
                <strong>{`Seu armazenamento está em ${storagePercent}%.`}</strong>
                <p>O Essencial amplia de 1 GB para 10 GB sem limitar projetos, clientes ou fotos por galeria.</p>
              </div>
              <button type="button" onClick={() => void upgrade()}>Ver planos</button>
            </div>
          )}
        </>
      )}

    </section>
  );
}
