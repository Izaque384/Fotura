"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "../lib/supabase-client";
import { useI18n } from "./components/I18nProvider";
import { stripLocalePrefix, withLocalePath } from "../lib/i18n";
import "./studio-navigation.css";
import {ChevronDownIcon,UserIcon} from "./components/FoturaIcons";
import AvisosFotura from "./components/AvisosFotura";

type T = "painel" | "galerias" | "projetos" | "selecoes" | "vendas" | "clientes" | "assinatura" | "ajuda" | "config" | "admin" | "sair" | "menu" | "fechar";

function Icone({ tipo }: { tipo: T }) {
  const common = { "aria-hidden": true as const };
  if (tipo === "painel") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6"/></svg>;
  if (tipo === "galerias") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 15 3-3 3 3 2-2 4 3"/></svg>;
  if (tipo === "projetos") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 7.5h7l2 2h9v8.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 7.5V6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v1.5"/></svg>;
  if (tipo === "selecoes") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 6h12M8 12h12M8 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2"/></svg>;
  if (tipo === "vendas") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 7h16M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M8 12h8M12 9v6"/></svg>;
  if (tipo === "clientes") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="9" cy="8" r="3"/><path d="M3.5 19c.5-3.5 2.3-5.3 5.5-5.3s5 1.8 5.5 5.3M16 8.5a2.5 2.5 0 1 1 0 5M17 14.5c2.2.4 3.3 1.8 3.5 4.5"/></svg>;
  if (tipo === "assinatura") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M7 14h4"/></svg>;
  if (tipo === "ajuda") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9"/><path d="M9.8 9a2.3 2.3 0 1 1 3.7 1.8c-.9.6-1.5 1-1.5 2.2"/><path d="M12 17h.01"/></svg>;
  if (tipo === "config") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 7h16M4 17h16"/><circle cx="10" cy="7" r="2"/><circle cx="15" cy="17" r="2"/></svg>;
  if (tipo === "admin") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3 20 6v5c0 5-3.2 8.3-8 10-4.8-1.7-8-5-8-10V6l8-3Z"/><path d="M9 12h6M12 9v6"/></svg>;
  if (tipo === "sair") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M15 12H4M8 8l-4 4 4 4M13 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5"/></svg>;
  if (tipo === "fechar") return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18"/></svg>;
  return <svg {...common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg>;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function MenuFotografo({children}:{children?:React.ReactNode}={}) {
  const router = useRouter();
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
  const [drawer, setDrawer] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [dragProgress, setDragProgress] = useState<number | null>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const [night,setNight]=useState(false);
  useEffect(()=>{try{setNight(localStorage.getItem("fotura:studio-theme")==="dark")}catch{}},[]);
  const sidebarRef = useRef<HTMLElement>(null);
  const gestureRef = useRef<{ x: number; y: number; aberto: boolean; width: number; ativo: boolean; progresso: number } | null>(null);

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
    }, 300);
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
        const body = await resposta.json() as { suspensao?: { ativa?: boolean } };
        if (ativo && body.suspensao?.ativa) {
          await supabase.auth.signOut();
          router.replace(withLocalePath("/login?suspensa=1", locale));
        }
      } catch {}
    })();
    return () => { ativo = false; };
  }, [locale, router, supabase, uid]);

  useEffect(() => {
    if (!uid) { setAdmin(false); return; }
    let ativo = true;
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        const resposta = await fetch("/api/admin/acesso", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const body = await resposta.json().catch(() => null) as { admin?: boolean } | null;
        if (ativo) setAdmin(resposta.ok && body?.admin === true);
      } catch {
        if (ativo) setAdmin(false);
      }
    })();
    return () => { ativo = false; };
  }, [supabase, uid]);

  useEffect(() => {
    setAdminNaoLidas(0);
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
      const [{ data: perfil }, { data: galerias }] = await Promise.all([
        supabase.from("perfis").select("notif_visto_em").eq("id", uid).maybeSingle(),
        supabase.from("galerias").select("id").eq("user_id", uid),
      ]);
      if (!ativo) return;
      const ids = (galerias ?? []).map((g) => g.id as string);
      if (!ids.length) { setSelecoesNaoLidas(0); return; }
      const { data: selecoes } = await supabase.from("selecoes").select("atualizado_em").in("galeria", ids).eq("finalizada", true);
      if (!ativo) return;
      const visto = (perfil?.notif_visto_em as string | null) ?? null;
      setSelecoesNaoLidas((selecoes ?? []).filter((s) => !visto || Boolean(s.atualizado_em && (s.atualizado_em as string) > visto)).length);
    }
    void atualizarNaoLidas();
    const intervalo = window.setInterval(() => void atualizarNaoLidas(), 60_000);
    const aoVisivel = () => { if (document.visibilityState === "visible") void atualizarNaoLidas(); };
    document.addEventListener("visibilitychange", aoVisivel);
    return () => { ativo = false; window.clearInterval(intervalo); document.removeEventListener("visibilitychange", aoVisivel); };
  }, [supabase, uid]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 980px)");
    const atualizar = () => setMobile(media.matches);
    atualizar();
    media.addEventListener("change", atualizar);
    return () => media.removeEventListener("change", atualizar);
  }, []);

  useEffect(() => {
    if (!mobile) {
      setDragProgress(null);
      gestureRef.current = null;
      return;
    }

    const EDGE = 30;
    const LIMIAR = 0.28;

    function inicio(event: TouchEvent) {
      if (event.touches.length !== 1) return;
      const toque = event.touches[0];
      const width = sidebarRef.current?.getBoundingClientRect().width ?? Math.min(286, window.innerWidth * 0.84);
      const dentroDoMenu = toque.clientX <= width;

      if (!drawer && toque.clientX > EDGE) return;
      if (drawer && !dentroDoMenu) return;

      gestureRef.current = {
        x: toque.clientX,
        y: toque.clientY,
        aberto: drawer,
        width,
        ativo: true,
        progresso: drawer ? 1 : 0,
      };
      setDragProgress(drawer ? 1 : 0);
    }

    function mover(event: TouchEvent) {
      const gesto = gestureRef.current;
      if (!gesto?.ativo || event.touches.length !== 1) return;
      const toque = event.touches[0];
      const dx = toque.clientX - gesto.x;
      const dy = toque.clientY - gesto.y;

      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 12) {
        gesto.ativo = false;
        setDragProgress(null);
        return;
      }

      if (Math.abs(dx) < 5) return;
      if ((!gesto.aberto && dx < 0) || (gesto.aberto && dx > 0)) return;

      if (Math.abs(dx) > Math.abs(dy) * 1.08) event.preventDefault();
      const progresso = gesto.aberto
        ? Math.max(0, Math.min(1, 1 + dx / gesto.width))
        : Math.max(0, Math.min(1, dx / gesto.width));
      gesto.progresso = progresso;
      setDragProgress(progresso);
    }

    function fim() {
      const gesto = gestureRef.current;
      if (!gesto) return;
      const progresso = gesto.progresso;
      if (gesto.ativo) {
        if (gesto.aberto) setDrawer(progresso > 1 - LIMIAR);
        else setDrawer(progresso >= LIMIAR);
      }
      gestureRef.current = null;
      setDragProgress(null);
    }

    window.addEventListener("touchstart", inicio, { passive: true });
    window.addEventListener("touchmove", mover, { passive: false });
    window.addEventListener("touchend", fim, { passive: true });
    window.addEventListener("touchcancel", fim, { passive: true });
    return () => {
      window.removeEventListener("touchstart", inicio);
      window.removeEventListener("touchmove", mover);
      window.removeEventListener("touchend", fim);
      window.removeEventListener("touchcancel", fim);
    };
  }, [mobile, drawer]);

  useEffect(() => { setDrawer(false); setDragProgress(null); }, [pathname]);

  useEffect(() => {
    ["/dashboard", "/dashboard/projetos", "/dashboard/vendas", "/dashboard/clientes", "/dashboard/assinatura", "/ajuda", "/configuracoes", "/perfil"].forEach((rota) => router.prefetch(rota));
  }, [router]);

  useEffect(() => {
    if (!drawer) return;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const sidebar = sidebarRef.current;
    const primeiro = sidebar?.querySelector<HTMLElement>('[aria-current="page"]') ?? sidebar?.querySelector<HTMLElement>(FOCUSABLE);
    const restore=trigger.current;
    const frame=requestAnimationFrame(() => (primeiro ?? sidebar)?.focus());

    function teclado(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault(); setDrawer(false); return;
      }
      if (event.key !== "Tab" || !sidebar) return;
      const focaveis = Array.from(sidebar.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((elemento) => !elemento.hasAttribute("disabled"));
      if (!focaveis.length) return;
      const primeiroFoco = focaveis[0], ultimoFoco = focaveis[focaveis.length - 1];
      if (event.shiftKey && document.activeElement === primeiroFoco) { event.preventDefault(); ultimoFoco.focus(); }
      else if (!event.shiftKey && document.activeElement === ultimoFoco) { event.preventDefault(); primeiroFoco.focus(); }
    }
    window.addEventListener("keydown", teclado);
    return () => { cancelAnimationFrame(frame);restore?.focus({preventScroll:true}); window.removeEventListener("keydown", teclado); document.body.style.overflow = overflowAnterior; };
  }, [drawer, mobile]);

  async function sair() { await supabase.auth.signOut(); router.replace(withLocalePath("/login", locale)); }

  const itensPrincipais: { rota: string; label: string; tipo: T; exato?: boolean }[] = [
    { rota: "/dashboard", label: t("Painel"), tipo: "painel", exato: true },
    { rota: "/dashboard/projetos", label: t("Projetos"), tipo: "projetos" },
    { rota: "/dashboard/clientes", label: t("Clientes"), tipo: "clientes" },
    { rota: "/dashboard/vendas", label: t("Vendas"), tipo: "vendas" },
  ];
  const itensSecundarios: { rota: string; label: string; tipo: T; exato?: boolean }[] = [
    { rota: "/dashboard/assinatura", label: t("Planos"), tipo: "assinatura", exato: true },
    { rota: "/configuracoes", label: t("Configurações"), tipo: "config", exato: true },
    { rota: "/ajuda", label: t("Ajuda e feedback"), tipo: "ajuda", exato: true },
  ];

  function navegar(item: { rota: string; tipo: T }) {
    setDrawer(false);
    if(item.rota==="/perfil#portfolio" && appPathname==="/perfil") document.getElementById("portfolio")?.scrollIntoView();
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

  const inicial = (nome || email || "F")[0].toUpperCase();
  const menuOculto = !drawer && dragProgress===null;
  const links:typeof itensPrincipais = [...itensPrincipais.slice(0,3),
    {rota:"/dashboard/atividade",label:t("Atividade"),tipo:"galerias"},
    {rota:"/perfil#portfolio",label:t("Portfólio"),tipo:"config"},
    ...itensPrincipais.slice(3)];
  function findProject(){
    const field=document.querySelector<HTMLInputElement>(".projects-page input.search");
    if(field){field.focus();field.select();return}
    router.push(withLocalePath("/dashboard/projetos?buscar=1",locale));
  }
  return <>
    <style>{`.mf-ic svg{width:20px;height:20px}.mf-mobile-btn{display:none}.mf-drawer-close{display:none}.mf-backdrop{display:none}.mf-side{position:fixed;inset:0 auto 0 0;width:236px;z-index:60;display:flex;flex-direction:column;padding:22px 16px;box-sizing:border-box;background:linear-gradient(180deg,rgba(255,255,255,.72),rgba(232,235,243,.46));border-right:1px solid rgba(43,51,72,.14);box-shadow:8px 0 32px rgba(31,41,55,.08);backdrop-filter:blur(28px) saturate(104%);-webkit-backdrop-filter:blur(28px) saturate(104%)}.mf-brand{display:flex;align-items:center;gap:10px;background:none;border:0;cursor:pointer;padding:4px 8px 18px}.mf-brand-tx{font-size:18px;font-weight:700;letter-spacing:3px;color:var(--ft-text)}.mf-brand-ic{width:30px;height:26px}.mf-nav{display:flex;flex-direction:column;gap:4px}.mf-nav-secondary{margin-top:18px;padding-top:14px;border-top:1px solid rgba(43,51,72,.10)}.mf-item,.mf-sair{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:44px;padding:11px 12px;border-radius:var(--ft-radius-card);background:none;border:1px solid transparent;color:#4C5670;font:500 14px inherit;cursor:pointer}.mf-item:hover{background:rgba(255,255,255,.52);color:#1D253A;border-color:rgba(43,51,72,.08)}.mf-item.ativo{color:#1B2338;background:linear-gradient(90deg,rgba(17,150,252,.12),rgba(93,13,250,.07));border-color:rgba(74,108,247,.18);box-shadow:inset 3px 0 0 #4A6CF7,0 6px 18px rgba(55,68,110,.055)}.mf-admin{color:#46516B;border-color:rgba(43,51,72,.12);background:rgba(255,255,255,.20)}.mf-admin:hover{border-color:rgba(74,108,247,.20);background:rgba(255,255,255,.46);color:#20283D}.mf-ic{width:20px;height:20px;display:flex}.mf-badge{margin-left:auto;min-width:18px;height:18px;padding:0 5px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;background:#ff6b75;color:#fff;font-size:var(--ft-font-xs);font-weight:700;line-height:1;box-shadow:0 0 0 3px rgba(255,107,117,.08)}.mf-bottom{margin-top:auto;display:flex;flex-direction:column;gap:8px}.mf-top-user{position:absolute;top:17px;right:max(24px,calc((100vw - 1356px)/2 + 40px));z-index:54;display:flex;align-items:center;gap:10px;min-height:44px;padding:4px 7px;border:0;border-radius:14px;background:transparent;color:var(--ft-text);text-align:left;cursor:pointer;transition:background .16s,transform .16s}.mf-top-user:hover{background:rgba(65,52,111,.05)}.mf-top-user:active{transform:translateY(1px)}.mf-top-avatar{width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,var(--ft-brand-blue),var(--ft-brand-purple));color:#fff;font-size:13px;font-weight:700;overflow:hidden;flex:none;box-shadow:0 0 0 1px rgba(255,255,255,.08)}.mf-top-avatar img{width:100%;height:100%;object-fit:cover;background:var(--ft-surface)}.mf-top-user-info{min-width:0;max-width:150px}.mf-top-greeting,.mf-top-role{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mf-top-greeting{font-size:var(--ft-font-sm);font-weight:700;line-height:1.25}.mf-top-role{font-size:var(--ft-font-xs);color:#777e99;margin-top:2px}.mf-sair{color:#b98a8a}.mf-shift{padding-left:236px}.mf-item:focus-visible,.mf-sair:focus-visible,.mf-brand:focus-visible,.mf-drawer-close:focus-visible,.mf-top-user:focus-visible{outline:2px solid #7ea2ff;outline-offset:2px}@media(max-width:980px){.mf-side{width:min(286px,84vw);transform:translateX(-105%);transition:transform .22s ease-out;will-change:transform}.mf-side.aberta{transform:none}.mf-mobile-btn{display:grid;place-items:center;position:fixed;top:max(12px,env(safe-area-inset-top));left:12px;width:44px;height:44px;padding:0;border:1px solid rgba(43,51,72,.14);border-radius:14px;background:linear-gradient(135deg,rgba(255,255,255,.78),rgba(232,235,243,.52));color:#29324A;box-shadow:0 10px 28px rgba(31,41,55,.10),inset 0 1px 0 rgba(255,255,255,.92);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);cursor:pointer;z-index:54;transition:transform .16s ease,background .18s ease,box-shadow .18s ease}.mf-mobile-btn:hover{background:linear-gradient(135deg,rgba(255,255,255,.90),rgba(238,240,246,.66));box-shadow:0 12px 30px rgba(31,41,55,.12),inset 0 1px 0 rgba(255,255,255,.98)}.mf-mobile-btn:active{transform:scale(.96)}.mf-mobile-btn svg{width:20px;height:20px}.mf-drawer-close{display:grid;place-items:center;position:absolute;top:15px;right:13px;width:38px;height:38px;padding:0;border:1px solid var(--ft-border);border-radius:10px;background:var(--ft-surface-soft);color:var(--ft-text-secondary);cursor:pointer;z-index:2}.mf-drawer-close svg{width:18px;height:18px}.mf-brand{padding-right:48px}.mf-backdrop{display:block;position:fixed;inset:0;z-index:55;background:rgba(3,3,12,.68);opacity:0;pointer-events:none;transition:opacity .22s ease-out}.mf-backdrop.aberta{opacity:1;pointer-events:auto}.mf-top-user{position:fixed;top:max(12px,env(safe-area-inset-top));right:12px;width:44px;height:44px;min-height:44px;padding:3px;gap:0;justify-content:center;border-radius:14px;z-index:54}.mf-top-user-info{display:none}.mf-top-avatar{width:36px;height:36px}.mf-shift{padding-left:0}}`}</style>
    <div className="studio-navigation" data-night={night}>
      <div className="sn-inner">
        <button className="sn-brand" onClick={()=>router.push(withLocalePath("/dashboard",locale))} aria-label={t("Ir para o painel")}>
          <img src="/favicon.svg" alt=""/>FOTURA
        </button>
        <nav aria-label={t("Navegação do fotógrafo")}>
        {links.map(item=>{
          const current = item.exato ? appPathname===item.rota : appPathname===item.rota || appPathname.startsWith(item.rota+"/");
          return <button key={item.rota} aria-current={current?"page":undefined} onClick={()=>navegar(item)}>
            {item.tipo==="painel"?t("Estúdio"):item.label}
            {item.tipo==="projetos"&&selecoesNaoLidas>0&&<sup>{selecoesNaoLidas>9?"9+":selecoesNaoLidas}</sup>}
          </button>
        })}
        </nav>
        <div className="sn-tools">
          <button title={t("Buscar projetos")} aria-label={t("Buscar projetos")} onClick={findProject}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg>
          </button>
          {appPathname==="/dashboard"&&<button title={t(night?"Tema claro":"Tema escuro")} aria-label={t(night?"Tema claro":"Tema escuro")} onClick={()=>{setNight(!night);try{localStorage.setItem("fotura:studio-theme",night?"light":"dark")}catch{}}}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={night?"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1":"M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"}/></svg>
          </button>}
          {children}
          <button type="button" ref={trigger} className="sn-account" aria-label={t("Abrir menu")} title={t("Conta e suporte")} aria-controls="mf-sidebar" aria-expanded={drawer} onClick={()=>setDrawer(!drawer)}>
            <i>{logo?<img src={logo} alt=""/>:inicial}</i><span>{nome||t("Minha conta")}</span><ChevronDownIcon size={16}/>
            {admin&&adminNaoLidas>0&&<sup>{adminNaoLidas>99?"99+":adminNaoLidas}</sup>}
          </button>
        </div>
      </div>
    </div>

    <div
      className={"mf-backdrop" + (drawer ? " aberta" : "")}
      style={mobile && dragProgress !== null ? { opacity: dragProgress, transition: "none", pointerEvents: dragProgress > .2 ? "auto" : "none" } : undefined}
      onClick={() => setDrawer(false)}
      aria-hidden="true"
    />
    <aside
      ref={sidebarRef}
      id="mf-sidebar"
      tabIndex={-1}
      className={"mf-side" + (drawer ? " aberta" : "")}
      style={mobile && dragProgress !== null ? { transform: `translateX(${-105 + dragProgress * 105}%)`, transition: "none" } : undefined}
      aria-label={t("Navegação do fotógrafo")}
      aria-hidden={menuOculto || undefined}
      inert={menuOculto || undefined}
    >
      <button type="button" className="mf-drawer-close" aria-label={t("Fechar menu")} onClick={() => setDrawer(false)}><Icone tipo="fechar"/></button>
      <button className="mf-brand" onClick={() => router.push(withLocalePath("/dashboard", locale))} aria-label={t("Ir para o painel")}><svg aria-hidden="true" className="mf-brand-ic" viewBox="0 0 115 101"><defs><linearGradient id="g"><stop stopColor="var(--ft-brand-blue)"/><stop offset="1" stopColor="var(--ft-brand-purple)"/></linearGradient></defs><path fill="url(#g)" d="M65 6 8 55c-8 10 5 18 19 12l35-32c3-3 7-4 11-4h17c10-1 19-13 19-19 0-4-3-6-7-6H65Zm6 40L29 83c-7 11 5 15 17 11l39-34c8-8 3-15-4-14H71Z"/></svg><span className="mf-brand-tx">FOTURA</span></button>
      <button className="mf-item" aria-current={appPathname==="/perfil"?"page":undefined} onClick={()=>{setDrawer(false);router.push(withLocalePath("/perfil",locale))}}><span className="mf-ic"><UserIcon/></span><span className="mf-tx">{t("Abrir perfil")}</span></button>
      <nav className="mf-nav">{links.map((item) => { const ativo = item.exato ? appPathname === item.rota : appPathname === item.rota || appPathname.startsWith(item.rota + "/"); const badge=item.tipo==="projetos"?selecoesNaoLidas:0; return <button key={item.rota} className={"mf-item" + (ativo ? " ativo" : "")} onClick={() => void navegar(item)} aria-current={ativo ? "page" : undefined} aria-label={badge?`${item.label}, ${badge} nova${badge===1?"":"s"}`:item.label} title={item.label}><span className="mf-ic"><Icone tipo={item.tipo}/></span><span className="mf-tx">{item.label}</span>{badge>0&&<span className="mf-badge" aria-hidden="true">{badge>9?"9+":badge}</span>}</button>; })}</nav><nav className="mf-nav mf-nav-secondary" aria-label={t("Conta e suporte")}>{itensSecundarios.map((item) => { const ativo = item.exato ? appPathname === item.rota : appPathname === item.rota || appPathname.startsWith(item.rota + "/"); return <button key={item.rota} className={"mf-item" + (ativo ? " ativo" : "")} onClick={() => void navegar(item)} aria-current={ativo ? "page" : undefined} aria-label={item.label} title={item.label}><span className="mf-ic"><Icone tipo={item.tipo}/></span><span className="mf-tx">{item.label}</span></button>; })}</nav>
      <div className="mf-bottom">{admin&&<button className="mf-item mf-admin" title={t("Administração")} aria-label={adminNaoLidas>0?`${t("Administração")}, ${adminNaoLidas} ${t("Notificações não lidas")}`:t("Administração")} onClick={()=>router.push("/admin")}><span className="mf-ic"><Icone tipo="admin"/></span><span className="mf-tx">{t("Administração")}</span>{adminNaoLidas>0&&<span className="mf-badge mf-admin-badge" aria-hidden="true">{adminNaoLidas>99?"99+":adminNaoLidas}</span>}</button>}<button className="mf-sair" onClick={sair} aria-label={t("Sair")}><span className="mf-ic"><Icone tipo="sair"/></span><span className="mf-tx">{t("Sair")}</span></button></div>
    </aside>
    <AvisosFotura uid={uid}/>
  </>;
}
