"use client";

import { ActionFeedback } from "../../components/PanelKit";
import {formatSize} from "../../../lib/format-size";
import {PanelLoading} from "../../components/PanelKit";
import { StatusPill, PanelButton } from "../../components/PanelKit";
import { useEffect, useMemo, useState } from "react";
import { selectedPaidPlan } from "../../../lib/landing-plan";
import { useRouter, useSearchParams } from "next/navigation";


import { PLANOS_FOTURA, type PlanoCodigo } from "../../../lib/billing-plans";
import { createClient } from "../../../lib/supabase-client";
import { registrarEventoProduto } from "../../../lib/product-analytics";
import { approvedMonthlyPrice, formatPricingAmount, normalizePricingCurrency, type PaidPlanCode, type PricingCurrency } from "../../../lib/pricing-markets";
import { CheckIcon } from "../../components/FoturaIcons";

type StatusBilling = {
  plano: { codigo: PlanoCodigo; nome: string; descricao: string };
  status: string;
  provedor: string | null;
  temAssinatura: boolean;
  periodoInicio: string | null;
  periodoFim: string | null;
  cancelarNoFim: boolean;
};

type UsageBilling = {
  usoMensalUpload?: {bytesEnviados:number;limiteBytes:number;reiniciaEm:string|null;bloqueado:boolean};
  uso: { galeriasAtivas: number; clientes: number; armazenamentoBytes: number; armazenamentoGb: number };
  limites: {
    galeriasAtivas: { usado: number; limite: number | null; excedido: boolean };
    clientes: { usado: number; limite: number | null; excedido: boolean };
    armazenamento: { usadoBytes: number; usadoGb: number; limiteGb: number | null; excedido: boolean };
  };
};

const comerciais: PaidPlanCode[] = ["essencial", "profissional", "studio"];

function dinheiro(centavos: number | null, currency: PricingCurrency) {
  if (centavos === null) return "—";
  return formatPricingAmount(centavos, currency, "pt");
}

function limite(valor: number | null, sufixo = "") {
  return valor === null ? "Ilimitado" : `${valor.toLocaleString("pt-BR")}${sufixo}`;
}

function percentual(usado: number, maximo: number | null) {
  if (maximo === null || maximo <= 0) return 0;
  return Math.min(100, Math.round((usado / maximo) * 100));
}

function statusLabel(status: string) {
  const mapa: Record<string, string> = {
    active: "Ativa",
    trialing: "Período de teste",
    past_due: "Pagamento pendente",
    canceled: "Cancelada",
    unpaid: "Não paga",
    incomplete: "Incompleta",
    incomplete_expired: "Expirada",
    paused: "Pausada",
  };
  return mapa[status] ?? status;
}

function dataPlano(valor: string | null) {
  if (!valor) return null;
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(valor));
}

export default function BillingPanel() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const selected = selectedPaidPlan(useSearchParams())?.codigo;
  const [status, setStatus] = useState<StatusBilling | null>(null);
  const [usage, setUsage] = useState<UsageBilling | null>(null);
  const [carregando, setCarregando] = useState(true);
  useEffect(() => {
    if (selected && !carregando) document.getElementById("plan-" + selected)?.scrollIntoView({block:"center"});
  }, [selected, carregando]);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [processando, setProcessando] = useState<PlanoCodigo | "portal" | null>(null);
  const [currency, setCurrency] = useState<PricingCurrency>("BRL");

  useEffect(() => {
    const retorno = new URLSearchParams(window.location.search).get("checkout");
    if (retorno === "success") setAviso("Retorno da contratação recebido. Estamos conferindo sua assinatura com a Stripe.");
    if (retorno === "cancel") setAviso("Contratação cancelada. Nenhuma alteração foi feita no seu plano.");
  }, []);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      const { data: auth } = await supabase.auth.getSession();
      const session = auth.session;
      if (!session) { router.replace("/login"); return; }
      try {
        const headers = { Authorization: `Bearer ${session.access_token}` };
        const rStatus = await fetch("/api/billing/status", { headers, cache: "no-store" });
        const [rUsage, rMarket] = await Promise.all([
          fetch("/api/billing/usage", { headers, cache: "no-store" }),
          fetch("/api/pricing/market", { cache: "no-store" }),
        ]);
        if (!rStatus.ok || !rUsage.ok) throw new Error("billing_load_failed");
        const [s, u] = await Promise.all([rStatus.json(), rUsage.json()]);
        if (rMarket.ok) {
          const market = await rMarket.json().catch(() => null) as { currency?: string } | null;
          const marketCurrency = normalizePricingCurrency(market?.currency);
          if (marketCurrency) setCurrency(marketCurrency);
        }
        if (!ativo) return;
        const statusCarregado = s as StatusBilling;
        const usageCarregado = u as UsageBilling;
        setStatus(statusCarregado);
        setUsage(usageCarregado);
        if (new URLSearchParams(window.location.search).get("checkout") === "success") {
          setAviso(statusCarregado.temAssinatura && ["active", "trialing"].includes(statusCarregado.status)
            ? "Assinatura confirmada. Seu plano já está disponível."
            : "Ainda não foi possível confirmar a assinatura. Atualize a página em instantes; não contrate novamente.");
        }
        const limiteGb = usageCarregado.limites?.armazenamento?.limiteGb ?? null;
        const usoGb = usageCarregado.uso?.armazenamentoGb ?? 0;
        registrarEventoProduto("plan_page_view", {
          token: session.access_token,
          rota: "/dashboard/assinatura",
          detalhes: {
            plano: statusCarregado.plano.codigo,
            armazenamento_percentual: limiteGb && limiteGb > 0 ? Math.min(100, Math.round((usoGb / limiteGb) * 100)) : 0,
          },
        });
      } catch {
        if (ativo) setErro("Não foi possível carregar os dados da assinatura agora.");
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => { ativo = false; };
  }, [router, supabase]);

  async function accessToken() {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }

  async function escolher(plano: PlanoCodigo) {
    if (processando) return;
    setErro(""); setAviso(""); setProcessando(plano);
    try {
      const token = await accessToken();
      if (!token) { router.replace("/login"); return; }
      const resposta = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ plano, currency }),
      });
      const dados = await resposta.json().catch(() => ({})) as { url?: string; error?: string };
      if (!resposta.ok || !dados.url) throw new Error(dados.error || "Não foi possível iniciar o checkout.");
      registrarEventoProduto("plan_checkout_started", {
        token,
        rota: "/dashboard/assinatura",
        detalhes: {
          plano,
          plano_atual: status?.plano.codigo ?? "sem_plano",
          origem: "pagina_plano",
          currency,
        },
      });
      window.location.assign(dados.url);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível iniciar o checkout.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      setProcessando(null);
    }
  }

  async function gerenciar() {
    if (processando) return;
    setErro(""); setAviso(""); setProcessando("portal");
    try {
      const token = await accessToken();
      if (!token) { router.replace("/login"); return; }
      const resposta = await fetch("/api/billing/portal", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const dados = await resposta.json().catch(() => ({})) as { url?: string; error?: string };
      if (!resposta.ok || !dados.url) throw new Error(dados.error || "Não foi possível abrir o gerenciamento da assinatura.");
      window.location.assign(dados.url);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível abrir o gerenciamento da assinatura.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      setProcessando(null);
    }
  }

  const atual = status?.plano.codigo ?? "sem_plano";
  const planoAtual = PLANOS_FOTURA[atual];
  const bytesUsados=usage?.limites?.armazenamento?.usadoBytes??usage?.uso.armazenamentoBytes;
  const armazenamentoUsado=(bytesUsados??0)/1024**3;
  const uploadMensal=usage?.usoMensalUpload;
  const uploadsUsadosGb=(uploadMensal?.bytesEnviados??0)/(1024**3);
  const limiteUploadMensalGb=(uploadMensal?.limiteBytes??0)>0 ? ((uploadMensal?.limiteBytes??0)/(1024**3)):planoAtual.limites.uploadMensalGb;
  const gerenciadaStripe = Boolean(status?.temAssinatura);
  const statusRestrito = status ? ["canceled", "unpaid", "paused", "incomplete", "incomplete_expired"].includes(status.status) : false;
  const rotuloStatusAtual = atual === "sem_plano" ? "Sem assinatura" : statusLabel(status?.status ?? "active");
  const dataPeriodoFim = dataPlano(status?.periodoFim ?? null);
  const avisoCobranca=!status?null:
    status.status==="past_due"
      ?"Existe uma pendência de pagamento. Atualize a forma de pagamento na Stripe para evitar a interrupção do plano."
      :status.cancelarNoFim
        ?`A assinatura está programada para encerrar${dataPeriodoFim?` em ${dataPeriodoFim}`:" ao fim do ciclo atual"}. Até lá, seus recursos continuam disponíveis.`
        :statusRestrito
          ?"A assinatura paga não está ativa. Sua conta está usando os limites do plano Grátis até uma nova contratação."
          :null;


  return <section className="bill-page" aria-label="Planos e assinatura">
    <style>{`
      .bill-page{min-height:100vh;box-sizing:border-box;background:linear-gradient(180deg,var(--ft-bg-start) 0%,var(--ft-bg-end) 100%);color:var(--ft-text);padding:48px 5vw 82px calc(236px + 5vw)}
      .bill-wrap{width:100%;max-width:1180px;margin:0 auto}.bill-top{margin-bottom:20px}.bill-ey{font-size:10px;font-weight:800;letter-spacing:1.8px;color:#6B5BAE;text-transform:uppercase}.bill-h1{font-size:29px;letter-spacing:-.65px;margin:6px 0 5px}.bill-sub{margin:0;color:var(--ft-text-muted);font-size:12.5px;line-height:1.55;max-width:680px}
      .bill-notice{margin:0 0 16px;padding:11px 13px;border-radius:10px;border:1px solid #CFC6E3;background:#F7F3FC;color:#5E5678;font-size:var(--ft-font-sm);line-height:1.55}.bill-notice.warn{border-color:#E8D7AD;background:#FFF8E8;color:#7A6438}.bill-notice.err{border-color:#E7C7CC;background:#FAF0F2;color:#A0525D}
      .overview{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(330px,.92fr);gap:14px;margin-bottom:24px}.bill-card{background:rgba(250,248,253,.94);border:1px solid var(--ft-border-soft);border-radius:16px;box-shadow:0 10px 28px rgba(65,52,111,.05);min-width:0}
      .subscription{padding:20px}.subscription-top{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.subscription-plan{margin-top:4px;font-size:25px;font-weight:800;letter-spacing:-.45px;color:#252A41}.status-tag{flex:none;border-radius:999px;padding:6px 9px;font-size:var(--ft-font-xs);font-weight:800;background:#E9F5EF;border:1px solid #CBE4D6;color:var(--ft-success)}.status-tag.warn{background:#FFF6DF;border-color:#E8D7AD;color:#7A6438}.status-tag.danger{background:#FAF0F2;border-color:#E7C7CC;color:#A0525D}.subscription-desc{margin:8px 0 0;color:var(--ft-text-muted);font-size:var(--ft-font-sm);line-height:1.55;max-width:620px}.subscription-meta{display:flex;gap:7px;flex-wrap:wrap;margin-top:15px}.meta-chip{padding:7px 9px;border:1px solid #E0DAEB;border-radius:var(--ft-radius-control);background:var(--ft-surface-soft);color:#686E86;font-size:var(--ft-font-xs);font-weight:600}.meta-chip strong{color:#343950;margin-right:4px}.subscription-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}.manage-btn{height:35px;border:1px solid #CDC4E0;border-radius:var(--ft-radius-control);background:#F4F0F9;color:#57506E;padding:0 12px;font-family:inherit;font-size:var(--ft-font-sm);font-weight:700;cursor:pointer}.manage-btn:hover{background:#ECE6F4}.manage-btn:disabled{opacity:.5;cursor:default}
      .usage{padding:20px}.usage-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:16px}.usage-title{font-size:14px;font-weight:800;color:#292E45}.usage-caption{font-size:var(--ft-font-xs);color:var(--ft-text-muted)}.meter{margin-bottom:15px}.meter:last-child{margin-bottom:0}.meter-head{display:flex;justify-content:space-between;gap:12px;font-size:var(--ft-font-sm);margin-bottom:7px}.meter-head span:first-child{color:#5F657B;font-weight:700}.meter-head span:last-child{color:var(--ft-text-muted);font-weight:600}.track{height:6px;border-radius:999px;background:#E7E2EE;overflow:hidden}.fill{height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--ft-brand-blue),var(--ft-brand-purple))}

      .plans-head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;margin-bottom:13px}.plans-head h2{font-size:20px;letter-spacing:-.25px;margin:4px 0 0}.plans-head p{font-size:var(--ft-font-sm);color:var(--ft-text-muted);margin:0}.plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.plan{position:relative;padding:18px;display:flex;flex-direction:column;min-height:390px;background:var(--ft-surface);border:1px solid var(--ft-border-soft);border-radius:var(--ft-radius-panel);box-shadow:0 8px 24px rgba(65,52,111,.04)}.plan.featured{border-color:#BEB3DB;box-shadow:0 12px 30px rgba(65,52,111,.09)}.plan.current-plan{border-color:#A9CDB8;box-shadow:0 10px 28px rgba(63,124,91,.08)}.recommended,.current-plan-tag{position:absolute;right:14px;top:13px;border-radius:999px;font-size:var(--ft-font-xs);font-weight:800;padding:5px 8px}.recommended{background:linear-gradient(90deg,var(--ft-brand-blue),var(--ft-brand-purple));color:#fff}.current-plan-tag{background:#E9F5EF;border:1px solid #CBE4D6;color:var(--ft-success)}.plan-name{font-size:17px;font-weight:800;color:#2A2F46}.plan-desc{font-size:var(--ft-font-sm);line-height:1.5;color:var(--ft-text-muted);margin:6px 0 14px;min-height:46px}.price-row{display:flex;align-items:baseline;margin-bottom:9px}.price{font-size:34px;font-weight:800;letter-spacing:-1.1px;color:#252A41;line-height:1}.month{font-size:var(--ft-font-sm);color:#7B8094;margin-left:5px}.storage-size{display:inline-flex;align-items:center;align-self:flex-start;gap:4px;margin-bottom:4px;padding:6px 8px;border:1px solid #E1DCEB;border-radius:var(--ft-radius-control);background:var(--ft-surface-soft);color:#747A90}.storage-size strong{font-size:10px;font-weight:800;letter-spacing:0;color:#555D75}.storage-size span{font-size:var(--ft-font-xs);color:var(--ft-text-muted)}.features{display:grid;gap:8px;margin:16px 0 18px;padding:14px 0 0;border-top:1px solid #E7E2EE;list-style:none}.features li{font-size:var(--ft-font-xs);color:#626981;display:flex;align-items:flex-start;gap:7px;line-height:1.4}.features li svg{margin-top:1px;flex:none;color:var(--ft-success)}.plan-btn{margin-top:auto;width:100%;height:38px;border:1px solid #D0C8E2;border-radius:var(--ft-radius-control);background:#F4F0F9;color:#57506E;font-family:inherit;font-size:var(--ft-font-sm);font-weight:800;cursor:pointer}.plan-btn:hover:not(:disabled){background:#ECE6F4}.plan-btn.primary{border:0;background:linear-gradient(90deg,var(--ft-brand-blue),var(--ft-brand-purple));color:#fff}.plan-btn.current{background:#E9F5EF;border-color:#CBE4D6;color:var(--ft-success)}.plan-btn:disabled{opacity:.72;cursor:default}.fine{font-size:var(--ft-font-xs);color:#7B8095;text-align:center;margin-top:14px;line-height:1.5}.loading{min-height:45vh;display:grid;place-items:center;color:#747B97}
      @media(max-width:1100px){.plans{grid-template-columns:1fr 1fr}.plan:last-child{grid-column:1/-1}}
      @media(max-width:980px){.bill-page{padding-left:5vw}.overview{grid-template-columns:1fr}.plans{grid-template-columns:1fr}.plan:last-child{grid-column:auto}.plan{min-height:0}}
      @media(max-width:640px){.bill-page{padding:78px 16px 60px}.bill-h1{font-size:25px}.plans-head{align-items:flex-start;flex-direction:column}.subscription,.usage,.plan{padding:16px}.subscription-top{align-items:flex-start}.subscription-meta{gap:6px}.plan-desc{min-height:0}}
      .bill-page .billing-summary {
        display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);
        margin-bottom:24px;padding:clamp(18px,2vw,28px);gap:clamp(20px,2.5vw,36px);
      }
      .billing-summary>div {min-width:0}
      .billing-summary .billing-consumption {padding-left:clamp(20px,2.5vw,36px);border-left:1px solid var(--sn-rule)}
      .billing-summary .subscription-top,.billing-summary .meter-head {flex-wrap:wrap;gap:6px}
      .billing-summary .usage-head {margin:0 0 14px}
      .billing-summary .meter {margin:0 0 12px}
      .billing-summary .meter:last-child {margin:0}
      .billing-summary .usage-caption {margin:8px 0 0;line-height:1.5}
      @media(max-width:820px){
        .bill-page .billing-summary {grid-template-columns:minmax(0,1fr);gap:16px}
        .billing-summary .billing-consumption {border:0;border-top:1px solid var(--sn-rule);padding:16px 0 0}
      }
    `}</style>
    <div className="bill-wrap">
      <div className="studio-page-title"><h1>Planos e assinatura</h1></div>
      <ActionFeedback message={aviso} tone={aviso.includes("cancelada")?"warning":"success"}/>
      <ActionFeedback message={erro} tone={"error"}/>
      {avisoCobranca && <div className="bill-notice warn">{avisoCobranca}</div>}
      {carregando ? <PanelLoading shape="plans" label="Carregando assinatura"/> : <>
        <section className="bill-card billing-summary" aria-label="Assinatura e uso da conta">
          <div className="billing-current">
            <div className="subscription-top"><div><div className="bill-ey">Sua assinatura</div><div className="subscription-plan">{planoAtual.nome}</div></div><StatusPill status={statusRestrito?"Cancelado":status?.status==="past_due"?"Pendente":rotuloStatusAtual}>{rotuloStatusAtual}</StatusPill></div>
            <p className="subscription-desc">{planoAtual.descricao}</p>
            {(gerenciadaStripe||dataPeriodoFim)&&<div className="subscription-meta">
              {gerenciadaStripe && <span className="meta-chip"><strong>Cobrança</strong>{" "}Stripe</span>}
              {dataPeriodoFim && <span className="meta-chip"><strong>{status?.cancelarNoFim?"Encerra em":"Próximo ciclo"}</strong>{" "}{dataPeriodoFim}</span>}
            </div>}
            {gerenciadaStripe && <div className="subscription-actions"><PanelButton className="manage-btn" disabled={Boolean(processando)} onClick={()=>void gerenciar()}>{processando==="portal"?"Abrindo…":"Gerenciar assinatura"}</PanelButton></div>}
          </div>
          <div className="billing-consumption">
            <div className="usage-head"><div className="usage-title">Uso da conta</div></div>
            <div className="meter"><div className="meter-head"><span>Galerias ativas</span><span>{usage?.uso.galeriasAtivas ?? 0} / {limite(planoAtual.limites.galeriasAtivas)}</span></div><div className="track"><div className="fill" style={{width:`${percentual(usage?.uso.galeriasAtivas ?? 0, planoAtual.limites.galeriasAtivas)}%`}}/></div></div>
            <div className="meter"><div className="meter-head"><span>Clientes</span><span>{usage?.uso.clientes ?? 0} / {limite(planoAtual.limites.clientes)}</span></div><div className="track"><div className="fill" style={{width:`${percentual(usage?.uso.clientes ?? 0, planoAtual.limites.clientes)}%`}}/></div></div>
            <div className="meter"><div className="meter-head"><span>Armazenamento</span><span>{bytesUsados==null?"Indisponível":formatSize(bytesUsados)} / {limite(planoAtual.limites.armazenamentoGb," GB")}</span></div><div className="track"><div className="fill" style={{width:`${percentual(armazenamentoUsado, planoAtual.limites.armazenamentoGb)}%`}}/></div></div>
            <div className="meter"><div className="meter-head"><span>Envios neste mês (uso justo)</span><span>{uploadMensal?formatSize(uploadMensal.bytesEnviados):"Indisponível"} / {limite(limiteUploadMensalGb," GB")}</span></div><div className="track"><div className="fill" style={{width:`${percentual(uploadsUsadosGb,limiteUploadMensalGb)}%`}}/></div><p className="usage-caption">Volume enviado no mês, incluindo reenvios e arquivos excluídos posteriormente. {uploadMensal?.reiniciaEm ? `Reinicia em ${dataPlano(uploadMensal.reiniciaEm)}.` : "Renovação mensal (UTC)."}{uploadMensal?.bloqueado ? " Limite atingido." : ""}</p></div>
          </div>
        </section>

        <div className="plans-head"><div><div className="bill-ey">Planos pagos</div><h2>Escolha o espaço que combina com seu volume de trabalho</h2></div><p>Todos incluem galerias, clientes e fotos por galeria ilimitados.</p></div>
        <section className="plans">
          {comerciais.map((codigo) => { const p=PLANOS_FOTURA[codigo]; const ehAtual=atual===codigo && !statusRestrito; const ocupado=Boolean(processando); const destaque=codigo===(selected ?? "profissional"); return <article id={"plan-"+codigo} key={codigo} className={`plan${destaque?" featured":""}${ehAtual?" current-plan":""}`}>
            {ehAtual ? <span className="current-plan-tag">SEU PLANO</span> : destaque ? <span className="recommended">{selected ? "PLANO ESCOLHIDO" : "RECOMENDADO"}</span> : null}
            <div className="plan-name">{p.nome}</div><div className="plan-desc">{p.descricao}</div>
            <div className="price-row"><span className="price">{dinheiro(approvedMonthlyPrice(codigo, currency), currency)}</span><span className="month">/mês</span></div>
            <div className="storage-size"><strong>{limite(p.limites.armazenamentoGb," GB")}</strong>{" "}<span>de armazenamento</span></div>
            <ul className="features">
              <li><CheckIcon size={14}/>Galerias ativas ilimitadas</li>
              <li><CheckIcon size={14}/>Fotos por galeria ilimitadas</li>
              <li><CheckIcon size={14}/>Clientes ilimitados</li>
              <li><CheckIcon size={14}/><span>{`Até ${limite(p.limites.uploadMensalGb," GB")} de envios por mês (uso justo)`}</span></li>
              <li><CheckIcon size={14}/>Convites e avisos de entrega por e-mail</li>
              <li><CheckIcon size={14}/>Prova, comentários, senha e entrega final</li>
              <li><CheckIcon size={14}/>Venda de fotos extras via PIX direto</li>
              <li><CheckIcon size={14}/>{codigo==="essencial"?"Hero Minimal com logo, nome e cor":"Heroes Minimal, Premium e Tech"}</li>
              {p.recursos.heroFotoGaleria&&<li><CheckIcon size={14}/>Foto da galeria no fundo do hero</li>}
            </ul>
            <PanelButton primary={destaque&&!ehAtual} disabled={ehAtual||ocupado} className={`plan-btn${destaque&&!ehAtual?" primary":""}${ehAtual?" current":""}`} onClick={()=>void escolher(codigo)}>{ehAtual?"Plano atual":processando===codigo?"Abrindo checkout…":"Escolher plano"}</PanelButton>
          </article>; })}
        </section>
      </>}
    </div>
  </section>;
}
