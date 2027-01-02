"use client";

import { galleryStage } from "../lib/delivery-state";
import { isFreePlan } from "./components/ExtrasPlanNotice";

import { ActiveLine,useDirectoryMotion } from "./StudioMotion";
import {motion as M, AnimatePresence} from "motion/react";
import "./approved-directories.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "../lib/supabase-client";
import { useI18n } from "./components/I18nProvider";
import { stripLocalePrefix, withLocalePath } from "../lib/i18n";
import "./studio-navigation.css";
import "./internal-theme.css";
import "./studio-pages.css";
import {ChevronDownIcon,UserIcon,SettingsIcon,ShieldIcon} from "./components/FoturaIcons";
import StudioTools from "./StudioTools";
import AvisosFotura from "./components/AvisosFotura";

type Item = { rota: string; label: string; tipo: string; exato?: boolean };

export default function MenuFotografo({ onFreePlan }: { onFreePlan?: (free: boolean) => void } = {}) {
  const [free, setFree] = useState(false);
  const router = useRouter();
  const fx=useDirectoryMotion();
  const pathname = usePathname();
  const appPathname = stripLocalePrefix(pathname || "/");
  const { locale, t } = useI18n();
  const supabase = useMemo(() => createClient(), []);
  const [uid, setUid] = useState("");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [selecoesNaoLidas, setSelecoesNaoLidas] = useState(0);
  const [admin, setAdmin] = useState(false);
  const [adminNaoLidas, setAdminNaoLidas] = useState(0);
  const [open,setOpen] = useState(false);
  const account = useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const [night,setNight]=useState(false);
  const navigation = useRef<HTMLElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try { setNight(localStorage.getItem("fotura:studio-theme")==="dark"); } catch {}
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    const bar = navigation.current;
    const current = bar?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!bar || !current) return;
    const reveal = () => {
      const rect = current.getBoundingClientRect();
      const bounds = bar.getBoundingClientRect();
      if (rect.right > bounds.right) bar.scrollLeft += rect.right - bounds.right + 14;
      if (rect.left < bounds.left) bar.scrollLeft -= bounds.left - rect.left + 14;
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(bar);
    observer.observe(current);
    return () => observer.disconnect();
  }, [appPathname, admin, selecoesNaoLidas]);
  useEffect(() => {
    let ativo = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const { data } = await supabase.auth.getUser();
          if (!data.user || !ativo) return;
          const e = data.user.email ?? "";
          setUid(data.user.id);
          setEmail(e);
          const { data: perfil } = await supabase.from("perfis").select("nome_estudio,logo_url").eq("id", data.user.id).maybeSingle();
          if (!ativo) return;
          setNome((perfil?.nome_estudio as string | null)?.trim() || e.split("@")[0] || "Fotógrafo");
          setLogo((perfil?.logo_url as string | null) || null);
        } catch {}
      })();
    }, 0);
    return () => { ativo = false; window.clearTimeout(timer); };
  }, [supabase]);

  useEffect(() => {
    if (!uid) return;
    let ativo = true;
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        const resposta = await fetch("/api/billing/status", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!resposta.ok) return;
        const body = await resposta.json() as { plano?: { codigo?: string }; suspensao?: { ativa?: boolean } };
        if (ativo) {
          const freePlan = isFreePlan(body.plano?.codigo);
          setFree(freePlan);
          onFreePlan?.(freePlan);
        }
        if (ativo && body.suspensao?.ativa) {
          await supabase.auth.signOut();
          router.replace(withLocalePath("/login?suspensa=1", locale));
        }
      } catch {}
    })();
    return () => { ativo = false; };
  }, [locale, router, supabase, uid, onFreePlan]);

  useEffect(() => {
    if (!uid) return;
    let ativo = true;
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token || data.session?.user.id !== uid) return;
        const resposta = await fetch("/api/admin/acesso", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const body = await resposta.json().catch(() => null) as { admin?: boolean; papel?: string } | null;
        if (ativo) setAdmin(resposta.ok && body?.admin === true && body.papel === "owner");
      } catch {
        if (ativo) setAdmin(false);
      }
    })();
    return () => { ativo = false; };
  }, [supabase, uid]);

  useEffect(() => {
    if (!admin || !uid) return;
    let ativo = true;
    let ocupado = false;
    const controller = new AbortController();
    async function atualizarAdminNaoLidas() {
      if (!ativo || ocupado || document.visibilityState !== "visible") return;
      ocupado = true;
      try {
        const { data } = await supabase.auth.getSession();
        if (!ativo) return;
        if (!data.session || data.session.user.id !== uid) {
          setAdminNaoLidas(0);
          setAdmin(false);
          return;
        }
        const resposta = await fetch("/api/admin/notificacoes?modo=contador", {
          headers: { Authorization: `Bearer ${data.session.access_token}` },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!ativo) return;
        if (resposta.status === 401 || resposta.status === 403) {
          setAdminNaoLidas(0);
          setAdmin(false);
          return;
        }
        if (!resposta.ok) return;
        const body = await resposta.json() as { unread?: number };
        if (ativo && typeof body.unread === "number" && Number.isSafeInteger(body.unread) && body.unread >= 0) {
          setAdminNaoLidas(body.unread);
        }
      } catch { /* Keep the last confirmed count during transient failures. */ }
      finally { ocupado = false; }
    }
    void atualizarAdminNaoLidas();
    const intervalo = window.setInterval(() => void atualizarAdminNaoLidas(), 30_000);
    const atualizar = () => void atualizarAdminNaoLidas();
    document.addEventListener("visibilitychange", atualizar);
    window.addEventListener("focus", atualizar);
    return () => {
      ativo = false;
      controller.abort();
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", atualizar);
      window.removeEventListener("focus", atualizar);
    };
  }, [supabase, uid, admin, pathname]);

  useEffect(() => {
    if (!uid) return;
    let ativo = true;
    async function atualizarNaoLidas() {
      const [{ data: perfil }, { data: galerias }, { data: vendas }] = await Promise.all([
        supabase.from("perfis").select("notif_visto_em").eq("id", uid).maybeSingle(),
        supabase.from("galerias").select("id,etapa,link_ate,entrega_publicada_em").eq("user_id", uid),
        supabase.from("vendas_fotos").select("criado_em").eq("fotografo_id", uid).eq("status", "pendente"),
      ]);
      if (!ativo) return;
      const visto = (perfil?.notif_visto_em as string | null) ?? null;
      const nova = (quando: string | null | undefined) => !visto || Boolean(quando && quando > visto);
      const lista = galerias ?? [];
      const ids = lista.map((g) => g.id as string);
      let selecoesNovas = 0;
      if (ids.length) {
        const { data: selecoes } = await supabase.from("selecoes").select("atualizado_em").in("galeria", ids).eq("finalizada", true);
        if (!ativo) return;
        selecoesNovas = (selecoes ?? []).filter((s) => nova(s.atualizado_em as string | null)).length;
      }
      // O pontinho é indicador de novidade (como sempre foi), não de estado:
      // acende quando surge pendência nova desde a última vez que ele viu
      // as notificações, e apaga ao marcar como lidas.
      const agora = Date.now();
      const limite = agora + 7 * 86_400_000;
      const expirando = lista.filter((g) => {
        if (!g.link_ate) return false;
        const expira = new Date(`${g.link_ate}T23:59:59`).getTime();
        return expira > agora && expira <= limite;
      }).length;
      const preparando = lista.filter((g) => galleryStage(g) === "preparando_entrega").length;
      const pixNovos = (vendas ?? []).filter((v) => nova(v.criado_em as string | null)).length;
      // Entrega em preparação e galeria expirando não têm data própria de
      // "surgiu agora": contam como novidade só até a primeira leitura.
      const semData = visto ? 0 : preparando + expirando;
      setSelecoesNaoLidas(selecoesNovas + pixNovos + semData);
    }
    void atualizarNaoLidas();
    const intervalo = window.setInterval(() => void atualizarNaoLidas(), 60_000);
    const aoVisivel = () => { if (document.visibilityState === "visible") void atualizarNaoLidas(); };
    document.addEventListener("visibilitychange", aoVisivel);
    return () => { ativo = false; window.clearInterval(intervalo); document.removeEventListener("visibilitychange", aoVisivel); };
  }, [supabase, uid]);

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!account.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus({preventScroll:true});
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const itensPrincipais: Item[] = [
    { rota: "/dashboard", label: t("Estúdio"), tipo: "painel", exato: true },
    { rota: "/dashboard/projetos", label: t("Projetos"), tipo: "projetos" },
    { rota: "/dashboard/clientes", label: t("Clientes"), tipo: "clientes" },
    { rota: "/dashboard/atividade", label: t("Atividade"), tipo: "atividade" },
    { rota: "/dashboard/portfolio", label: t("Portfólio"), tipo: "portfolio" },
    { rota: "/dashboard/vendas", label: t("Vendas"), tipo: "vendas" },
  ];
  const itensSecundarios = [
    { rota: "/perfil", label: t("Perfil"), tipo: "perfil", icon: <UserIcon size={17}/> },
    { rota: "/configuracoes", label: t("Configurações"), tipo: "config", icon: <SettingsIcon size={17}/> },
    { rota: "/configuracoes?aba=planos", label: t("Planos e assinatura"), tipo: "planos", icon: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/></svg> },
    { rota: "/ajuda", label: t("Ajuda e feedback"), tipo: "ajuda", icon: <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 2.83c-.7.26-1 .67-1 1.67M12 17v.01"/></svg> },
  ];

  function navegar(item: Item) {
    setOpen(false);
    if (item.tipo === "ajuda") {
      router.push(withLocalePath(`/ajuda?origem=${encodeURIComponent(appPathname || "/dashboard")}`, locale));
      return;
    }
    if (item.tipo === "projetos" && uid && selecoesNaoLidas > 0) {
      const anterior = selecoesNaoLidas;
      setSelecoesNaoLidas(0);
      void supabase.from("perfis").upsert({ id: uid, notif_visto_em: new Date().toISOString() }).then(({ error }) => {
        if (error) setSelecoesNaoLidas(anterior);
      });
    }
    router.push(withLocalePath(item.rota, locale));
  }

  // Sair fica no menu da conta, onde todo mundo procura primeiro; antes só
  // existia dentro da página Perfil (item 7 da reanálise, 2026-12-26).
  async function sair() {
    setOpen(false);
    const { error } = await supabase.auth.signOut();
    if (!error) router.replace(withLocalePath("/login", locale));
  }

  const inicial = (nome?.trim() || email?.trim() || "F")[0].toUpperCase();
  const [panel,setPanel] = useState<"search"|"alerts"|null>(null);
  return <>
    <div className="studio-navigation" data-night={night}>
      <div className="sn-inner">
        <button className="sn-brand" onClick={()=>router.push(withLocalePath("/dashboard",locale))} aria-label={t("Ir para o painel")}>
          <img src="/favicon.svg" alt=""/>FOTURA
        </button>
        <nav ref={navigation} aria-label={t("Navegação do fotógrafo")}>
        {itensPrincipais.map(item=>{
          const current = item.exato ? appPathname===item.rota : appPathname===item.rota || appPathname.startsWith(item.rota+"/");
          return <button key={item.rota} aria-current={current?"page":undefined} onClick={()=>navegar(item)}>
            {item.label}{free && item.tipo === "vendas" && <small title="Venda de fotos extras via PIX a partir do plano Essencial"> Essencial</small>}{current&&<ActiveLine/>}
            {item.tipo==="projetos"&&selecoesNaoLidas>0&&<sup>{selecoesNaoLidas>9?"9+":selecoesNaoLidas}</sup>}
          </button>
        })}
        </nav>
        <div className="sn-tools">
          {admin && (
            <button
              type="button"
              className="sn-admin" data-tip={t("Administração")}
              aria-label={adminNaoLidas > 0
                ? `${t("Administração")} · ${adminNaoLidas} ${t("Notificações não lidas")}`
                : t("Administração")}
              onClick={()=>router.push("/admin")}
            >
              <ShieldIcon size={20}/>
              {adminNaoLidas > 0 && <span className="sn-admin-dot" aria-hidden="true"/>}
            </button>
          )}
          <button data-tip={t("Pesquisar no Fotura")} aria-label={t("Pesquisar no Fotura")} onClick={()=>setPanel("search")}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg>
          </button>
          <button data-tip={t(night?"Tema claro":"Tema escuro")} aria-label={t(night?"Tema claro":"Tema escuro")} onClick={()=>{setNight(!night);try{localStorage.setItem("fotura:studio-theme",night?"light":"dark")}catch{}}}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={night?"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1":"M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"}/></svg>
          </button>
          <button className="sn-alert" aria-label={t("Notificações")} data-tip={t("Notificações")} aria-expanded={panel==="alerts"} onClick={()=>setPanel("alerts")}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
            {selecoesNaoLidas>0 && <i className="sn-admin-dot"/>}
          </button>
          {panel && <StudioTools key={uid} mode={panel} uid={uid} count={selecoesNaoLidas} read={()=>setSelecoesNaoLidas(0)} close={()=>setPanel(null)}/>}
          <div className="sn-profile" ref={account}>
            <button type="button" ref={trigger} className="sn-account" aria-label={t("Menu da conta")} title={t("Menu da conta")} aria-controls={open?"sn-options":undefined} aria-expanded={open} onClick={()=>setOpen(!open)}>
              <i>{logo?<img src={logo} alt="" onError={()=>setLogo(null)}/>:inicial}</i><span>{nome||<span aria-hidden="true" style={{display:"inline-block",width:78,height:11,borderRadius:6,background:"var(--ft-border)"}}/>}</span><ChevronDownIcon size={16}/>
            </button>
            <AnimatePresence>{open && (
              <M.ul {...fx} exit={fx.initial||{opacity:0}} id="sn-options">
                {itensSecundarios.map(item=>(
                  <li key={item.rota}>
                    <button type="button" aria-current={appPathname===item.rota?"page":undefined} onClick={()=>navegar(item)}>
                      {item.icon}{item.label}
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" onClick={()=>void sair()}>
                    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>{t("Sair da conta")}
                  </button>
                </li>
              </M.ul>
            )}</AnimatePresence>
          </div>
        </div>
      </div>
    </div>
    <AvisosFotura uid={uid}/>
  </>;
}
