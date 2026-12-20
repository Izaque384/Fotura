"use client";

import { PanelButton } from "../components/PanelKit";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase-client";
type HeroEstilo = "minimal" | "premium" | "tech";
type Billing = { plano?: { nome?: string; recursos?: { heroEstudio?: boolean; heroPremiumTech?: boolean; heroFotoGaleria?: boolean } } };

export default function GalleryDefaults(){
  const [open,setOpen]=useState(false);
  return <details className="setting-card gallery-defaults" onToggle={e=>e.currentTarget.open&&setOpen(true)}>
    <summary>Padrões de capa das galerias</summary>
    {open&&<Preferences/>}
  </details>
}

function Preferences(){
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [heroAtivo, setHeroAtivo] = useState(false);
  const [heroEstilo, setHeroEstilo] = useState<HeroEstilo>("minimal");
  const [heroEstiloSalvo, setHeroEstiloSalvo] = useState<HeroEstilo>("minimal");
  const [heroFotoCapaAtivo, setHeroFotoCapaAtivo] = useState(false);
  const [podeHeroEstudio, setPodeHeroEstudio] = useState(false);
  const [podePremiumTech, setPodePremiumTech] = useState(false);
  const [podeFotoHero, setPodeFotoHero] = useState(false);
  const [planoNome, setPlanoNome] = useState("Sem plano");
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState(false);
  useEffect(() => {
    let ativo = true;
    void (async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) { router.replace("/login"); return; }
      const [{ data,error }, { data: { session } }] = await Promise.all([
        supabase.from("perfis").select("hero_galeria_ativo,hero_galeria_estilo,hero_foto_capa_ativo").eq("id", userData.user.id).maybeSingle(),
        supabase.auth.getSession(),
      ]);
      let recursos = { heroEstudio: false, heroPremiumTech: false, heroFotoGaleria: false };
      let nomePlano = "Sem plano";
      if (session?.access_token) {
        try {
          const r = await fetch("/api/billing/status", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
          if (r.ok) {
            const b = await r.json() as Billing;
            recursos = {
              heroEstudio: Boolean(b.plano?.recursos?.heroEstudio),
              heroPremiumTech: Boolean(b.plano?.recursos?.heroPremiumTech),
              heroFotoGaleria: Boolean(b.plano?.recursos?.heroFotoGaleria),
            };
            nomePlano = b.plano?.nome || nomePlano;
          }
        } catch {}
      }
      if (!ativo || error) {if(ativo){setErro(true);setMensagem("Não foi possível carregar os padrões.");setCarregando(false)}return;}
      const estiloSalvo = ((data?.hero_galeria_estilo as HeroEstilo | null) ?? "minimal");
      const estiloEfetivo = !recursos.heroPremiumTech && (estiloSalvo === "premium" || estiloSalvo === "tech") ? "minimal" : estiloSalvo;
      setHeroAtivo(Boolean(data?.hero_galeria_ativo) && recursos.heroEstudio);
      setHeroEstilo(estiloEfetivo);
      setHeroEstiloSalvo(estiloSalvo);
      setHeroFotoCapaAtivo(Boolean(data?.hero_foto_capa_ativo));
      setPodeHeroEstudio(recursos.heroEstudio);
      setPodePremiumTech(recursos.heroPremiumTech);
      setPodeFotoHero(recursos.heroFotoGaleria);
      setPlanoNome(nomePlano);
      setCarregando(false);
    })();
    return () => { ativo = false; };
  }, [router, supabase]);
  async function salvar() {
    if (salvando) return;
    setErro(false); setMensagem("");
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) { router.replace("/login"); return; }
    const previewEstiloBloqueado = !podePremiumTech && (heroEstilo === "premium" || heroEstilo === "tech");
    const estiloEfetivo: HeroEstilo = previewEstiloBloqueado ? heroEstiloSalvo : heroEstilo;
    const ativoEfetivo = podeHeroEstudio && heroAtivo;
    setSalvando(true);
    const { error } = await supabase.from("perfis").upsert({
      id: userData.user.id,
      hero_galeria_ativo: ativoEfetivo,
      hero_galeria_estilo: estiloEfetivo,
      hero_foto_capa_ativo: heroFotoCapaAtivo,
      atualizado_em: new Date().toISOString()
    });
    setSalvando(false);
    if (error) { setErro(true); setMensagem("Não foi possível salvar o perfil."); return; }
    setHeroAtivo(ativoEfetivo);
    setHeroEstiloSalvo(estiloEfetivo);
    if (!previewEstiloBloqueado) setHeroEstilo(estiloEfetivo);

    setMensagem("Padrões de capa salvos.");
  }
  if(carregando)return <p role="status">Carregando…</p>;
  return <div className="gallery-options">
    <p>O alinhamento padrão vale para os projetos que herdam o estilo do estúdio. Ajuste cada capa nas configurações do projeto.</p>
    <label><input type="checkbox" checked={heroAtivo} disabled={!podeHeroEstudio} onChange={e=>setHeroAtivo(e.target.checked)}/> Personalizar a abertura das galerias</label>
    <label><input type="checkbox" checked={podeFotoHero&&heroFotoCapaAtivo} disabled={!podeFotoHero||!podeHeroEstudio} onChange={e=>setHeroFotoCapaAtivo(e.target.checked)}/> Usar a foto de capa do projeto como fundo</label>
    <label>Estilo padrão
      <select disabled={!podeHeroEstudio} value={heroEstilo} onChange={e=>setHeroEstilo(e.target.value as HeroEstilo)}>
        <option value="minimal">Clássico · centralizado</option>
        <option value="premium" disabled={!podePremiumTech}>Editorial · à esquerda</option>
        <option value="tech" disabled={!podePremiumTech}>Moderno · à direita</option>
      </select>
    </label>
    <p>Opções disponíveis conforme o plano {planoNome}.</p>
    {mensagem&&<p role={erro?"alert":"status"}>{mensagem}</p>}
    {podeHeroEstudio&&<PanelButton primary onClick={salvar} disabled={salvando}>{salvando?"Salvando…":"Salvar padrões"}</PanelButton>}
  </div>;
}
