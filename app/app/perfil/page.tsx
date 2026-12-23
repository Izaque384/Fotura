"use client";

import { ActionFeedback } from "../components/PanelKit";
import ExtrasPlanNotice, { isFreePlan } from "../components/ExtrasPlanNotice";

import {PanelLoading} from "../components/PanelKit";
import { PanelButton } from "../components/PanelKit";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase-client";
import StudioHeader from "../components/StudioHeader";
import MenuFotografo from "../MenuFotografo";
import { useI18n } from "../components/I18nProvider";
import { withLocalePath } from "../../lib/i18n";
import "./studio-profile.css";
import {pixKey} from "../../lib/pix";

const TIPOS_LOGO = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_LOGO = 5 * 1024 * 1024;
export default function PerfilPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [enviandoLogo, setEnviandoLogo] = useState(false);
  const [nomeEstudio, setNomeEstudio] = useState("");
  const [corHero, setCorHero] = useState("#0b0b1a");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState(false);

  const [abertura,setAbertura] = useState(false);
  const [fotoFundo,setFotoFundo] = useState(false);
  const [free,setFree]=useState(false);
  const [planoVerificado,setPlanoVerificado]=useState(false);
  const [permissoes,setPermissoes] = useState({abertura:false,foto:false});
  const [key,setKey]=useState("");
  const [price,setPrice]=useState("");
  const [pixReady,setPixReady]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [email,setEmail]=useState("");
  const [avatar,setAvatar]=useState("");
  const {locale} = useI18n();
  async function sair() {
    const {error} = await supabase.auth.signOut();
    if(error){setErro(true);setMensagem("Não foi possível sair. Tente novamente.");return}
    router.replace(withLocalePath("/login",locale));
  }
  useEffect(() => {
    let ativo = true;
    void (async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) { router.replace("/login"); return; }

      const user=userData.user;
      const {data,error}=await supabase.from("perfis").select("nome_estudio,logo_url,cor_hero,hero_galeria_ativo,hero_foto_capa_ativo").eq("id",user.id).maybeSingle();
      if(!ativo)return;
      const pix=await supabase.from("pix_perfis").select("chave,preco_centavos").eq("fotografo_id",user.id).maybeSingle();
      if(!ativo)return;
      setPixReady(!pix.error);
      setKey(pix.data?.chave??"");
      setPrice(pix.data?(pix.data.preco_centavos/100).toFixed(2).replace(".",","):"");
      setEmail(user.email??"");
      setAvatar(user.user_metadata?.avatar_url||user.user_metadata?.picture||"");
      if(error){setErro(true);setMensagem("Não foi possível carregar a identidade do estúdio.");}
      setNomeEstudio((data?.nome_estudio as string | null) ?? "");
      setLogoUrl((data?.logo_url as string | null) ?? null);
      setCorHero(/^#[0-9a-fA-F]{6}$/.test(String(data?.cor_hero??""))?String(data?.cor_hero):"#0b0b1a");
      setAbertura(Boolean(data?.hero_galeria_ativo));
      setFotoFundo(Boolean(data?.hero_foto_capa_ativo));
      setCarregando(false);
      if (error) return;
      try {
        const {data:{session}} = await supabase.auth.getSession();
        if (!ativo || !session) return;
        const response = await fetch("/api/billing/status", {
          headers:{Authorization:`Bearer ${session.access_token}`}, cache:"no-store"
        });
        if (!response.ok) throw new Error();
        const plano = (await response.json()).plano;
        const recursos = plano?.recursos;
        if (ativo) setFree(isFreePlan(plano?.codigo));
        if(ativo)setPlanoVerificado(true);
        if (ativo) setPermissoes({
          abertura:Boolean(recursos?.heroEstudio),
          foto:Boolean(recursos?.heroEstudio && recursos?.heroFotoGaleria)
        });
      } catch {
        if (ativo) {setErro(true);setMensagem("Não foi possível verificar as opções de capa. Recarregue a página.");}
      }
    })();
    return () => { ativo = false; };
  }, [router, supabase]);
  async function enviarLogo(arquivo: File) {
    setErro(false); setMensagem("");
    if (!TIPOS_LOGO.has(arquivo.type)) {
      setErro(true); setMensagem("Use uma imagem PNG, JPG ou WEBP."); return;
    }
    if (arquivo.size <= 0 || arquivo.size > MAX_LOGO) {
      setErro(true); setMensagem("A logo deve ter no máximo 5 MB."); return;
    }
    const { data: session } = await supabase.auth.getSession();
    if (!session.session?.access_token) { router.replace("/login"); return; }
    const authHeader = { Authorization: "Bearer " + session.session.access_token };
    setEnviandoLogo(true);
    try {
      const mode = await fetch("/api/marca", { cache: "no-store" });
      if (!mode.ok) throw new Error("Não foi possível verificar o armazenamento.");
      const destination = await mode.json() as { provider?: string };
      let url: string;

      if (destination.provider === "r2") {
        const prepare = await fetch("/api/marca", {
          method: "POST", cache: "no-store",
          headers: { ...authHeader, "Content-Type": "application/json" },
          body: JSON.stringify({ acao: "preparar", mime: arquivo.type, bytes: arquivo.size }),
        });
        const reserved = await prepare.json() as {
          path?: string; url?: string; contentType?: string; error?: string
        };
        if (!prepare.ok || !reserved.url || !reserved.path ||
            reserved.contentType !== arquivo.type) {
          throw new Error(reserved.error || "Não foi possível preparar o envio ao R2.");
        }
        const uploaded = await fetch(reserved.url, {
          method: "PUT", headers: { "Content-Type": arquivo.type, "If-None-Match": "*" }, body: arquivo,
        });
        if (!uploaded.ok) throw new Error("O upload do logotipo para o R2 falhou.");
        const commit = await fetch("/api/marca", {
          method: "POST", cache: "no-store",
          headers: { ...authHeader, "Content-Type": "application/json" },
          body: JSON.stringify({ acao: "confirmar", path: reserved.path }),
        });
        const verified = await commit.json() as { logoUrl?: string; error?: string };
        if (!commit.ok || !verified.logoUrl) {
          throw new Error(verified.error || "Não foi possível confirmar o logotipo.");
        }
        url = verified.logoUrl;
      } else if (destination.provider === "supabase") {
        // Existing upload flow remains unchanged until final R2 cutover.
        const ext = arquivo.type === "image/png" ? "png" :
          arquivo.type === "image/webp" ? "webp" : "jpg";
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) throw new Error("Sessão expirada.");
        const caminho = userData.user.id + "/logo-" + Date.now() + "." + ext;
        const { error: uploadError } = await supabase.storage.from("marca")
          .upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
        if (uploadError) throw new Error("Não foi possível enviar a logo.");
        const { data } = supabase.storage.from("marca").getPublicUrl(caminho);
        url = data.publicUrl;
        const { error: profileError } = await supabase.from("perfis").upsert({
          id: userData.user.id, logo_url: url, atualizado_em: new Date().toISOString(),
        });
        if (profileError) throw new Error("O arquivo foi enviado, mas não foi possível atualizar o perfil.");
      } else {
        // Never fall back to Supabase when the provider selection is invalid.
        throw new Error("Destino de armazenamento inválido. Nada foi enviado.");
      }
      setLogoUrl(url);
      setMensagem("Logotipo atualizado.");
    } catch (error) {
      setErro(true);
      setMensagem(error instanceof Error ? error.message :
        "Não foi possível atualizar o logotipo.");
    } finally {
      setEnviandoLogo(false);
    }
  }
  async function salvar() {
    if (salvando) return;
    const cents=Math.round(Number(price.replace(",","."))*100);
    if(dirty&&(key.trim()||price)&&(!pixKey(key)||!/[a-zA-Z0-9]/.test(nomeEstudio.normalize("NFD"))||!/^\d+([.,]\d{1,2})?$/.test(price)||cents<100||cents>2147483647)){
      setErro(true);setMensagem("Confira nome do estúdio, chave PIX e preço mínimo de R$ 1,00.");return;
    }
    setErro(false); setMensagem("");
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) { router.replace("/login"); return; }
    setSalvando(true);
    const { error } = await supabase.from("perfis").upsert({
      id: userData.user.id,
      nome_estudio: nomeEstudio.trim(),
      cor_hero: corHero,
      ...(permissoes.abertura ? {hero_galeria_ativo: abertura} : {}),
      ...(permissoes.foto ? {hero_foto_capa_ativo: fotoFundo} : {}),
      atualizado_em: new Date().toISOString()
    });
    if(!error&&dirty&&pixReady){
      const pix=key.trim()?await supabase.from("pix_perfis").upsert({fotografo_id:userData.user.id,chave:pixKey(key),preco_centavos:cents})
        :await supabase.from("pix_perfis").delete().eq("fotografo_id",userData.user.id);
      if(pix.error){setSalvando(false);setErro(true);setMensagem("Perfil salvo, mas o PIX não foi atualizado. Tente novamente.");return}
      setDirty(false);
    }
    setSalvando(false);
    if (error) { setErro(true); setMensagem("Não foi possível salvar o perfil."); return; }

    setMensagem("Perfil do estúdio salvo com sucesso.");
  }
  useEffect(()=>{
    if(window.location.hash==="#portfolio") router.replace("/dashboard/portfolio");
  },[router]);
  if(carregando)return <main className="mf-shift"><MenuFotografo/><section style={{paddingTop:88,maxWidth:1100,margin:"auto"}}><PanelLoading shape="profile" label="Carregando perfil"/></section></main>;

  return <main className="profile mf-shift" data-studio="profile">
    <MenuFotografo/>

    <div className="profile-body">
      <StudioHeader title="Perfil" description="Gerencie sua conta e a identidade do seu estúdio."/>
      <div className="identity-layout">
        <section id="conta" className="identity-account">
          <h2>Conta</h2>
          <div className="identity-user">
            <div className="identity-avatar" aria-hidden="true">{avatar?<img src={avatar} alt=""/>:(email||"F")[0].toUpperCase()}</div>
            <div><strong>{nomeEstudio.trim()||"Sua conta Fotura"}</strong><p>{email||"E-mail não informado"}</p></div>
          </div>
          <div className="identity-actions">
            <PanelButton onClick={()=>router.push("/configuracoes#seguranca")}>Segurança e sessões</PanelButton>
            <PanelButton onClick={sair}>Sair da conta</PanelButton>
          </div>
        </section>
        <section className="identity-editor">
          <h2>Identidade do estúdio</h2>
          <p>Escolha como sua marca aparece nas galerias dos clientes.</p>
          <label className="field">
            <span className="field-label">Nome do estúdio</span>
            <input className="input" value={nomeEstudio} onChange={e=>setNomeEstudio(e.target.value)} maxLength={80} placeholder="Ex: Alvor Fotografia"/>
          </label>

          <div className="brand-grid">
          <div className="field">
            <span className="field-label">Logotipo</span>
            <div className="brand-block">
              <div className="preview">{logoUrl?<img src={logoUrl} alt="Logo atual do estúdio"/>:<span>SEM LOGO</span>}</div>
              <div className="file-wrap">
                <input id="profile-logo-upload" className="file profile-file-input" type="file" accept="image/png,image/jpeg,image/webp" disabled={enviandoLogo} onChange={e=>{const f=e.target.files?.[0];if(f)void enviarLogo(f);e.currentTarget.value="";}}/><label className={"profile-file-trigger"+(enviandoLogo?" busy":"")} htmlFor="profile-logo-upload">{enviandoLogo?"Enviando…":logoUrl?"Trocar logotipo":"Escolher imagem"}</label>
                <p className="hint">{enviandoLogo?"Atualizando sua marca…":"PNG, JPG ou WEBP · até 5 MB. Atualizado ao escolher."}</p>
              </div>
            </div>
          </div>

          <label className="field">
            <span className="field-label">Cor da marca</span>
            <div className="color-block">
              <input className="color" type="color" value={corHero} onChange={e=>setCorHero(e.target.value)}/>
              <div><div className="hex">{corHero.toUpperCase()}</div><div className="hint">Fundo da galeria quando não há foto de capa.</div></div>
            </div>
          </label>

          </div>

          <div className="cover-options">
            <label>
              <input type="checkbox" checked={abertura && permissoes.abertura} disabled={!permissoes.abertura || salvando} onChange={e=>setAbertura(e.target.checked)}/>
              Personalizar a abertura das galerias
            </label>
            <label>
              <input type="checkbox" aria-describedby="cover-plan" checked={abertura && fotoFundo && permissoes.foto} disabled={!permissoes.foto || salvando} onChange={e=>{setFotoFundo(e.target.checked);if(e.target.checked)setAbertura(true)}}/>
              Usar a foto de capa do projeto como fundo
            </label>
            <div id="cover-plan" className="hint">{!planoVerificado?(erro?"Opções de capa indisponíveis.":"Verificando plano…"):permissoes.foto?"A foto definida no projeto aparecerá na abertura da galeria após salvar.":<>Foto de capa disponível a partir do plano Profissional. Sua galeria usa a cor do estúdio. <a href={withLocalePath("/configuracoes?aba=planos",locale)} style={{color:"inherit",textDecoration:"underline"}}>Ver planos</a></>}</div>
          </div>
          <div id="pix" className="field">
            <h3>PIX para fotos extras</h3>
            {free && <ExtrasPlanNotice profile/>}
            <p className="hint">Você recebe diretamente e confere o depósito em Vendas. A chave aparece no código enviado ao cliente. Prefira uma chave aleatória.</p>
            <div className="field"><label htmlFor="pix-key" className="field-label">Chave PIX</label>
              <input id="pix-key" className="input" disabled={!pixReady||salvando} value={key} autoComplete="off" placeholder="CPF, CNPJ, e-mail, +55 ou chave aleatória" onChange={e=>{setDirty(true);setKey(e.target.value)}}/>
            </div>
            <div className="field"><label htmlFor="pix-price" className="field-label">Preço padrão por foto extra (R$)</label>
              <input id="pix-price" className="input" disabled={!pixReady||salvando} value={price} inputMode="decimal" placeholder="8,00" onChange={e=>{setDirty(true);setPrice(e.target.value)}}/>
            </div>
            <p className="hint">{pixReady?"Mínimo de R$ 1,00. Ajuste o valor em cada projeto. Para remover o PIX, limpe os dois campos. Pedidos em aberto mantêm a chave original.":"Não foi possível carregar o PIX. Atualize a página."}</p>
          </div>
          <footer>
            <ActionFeedback message={mensagem} tone={erro?"error":"success"}/>
            <PanelButton primary disabled={salvando||enviandoLogo} onClick={()=>void salvar()}>{salvando?"Salvando…":"Salvar alterações"}</PanelButton>
          </footer>
        </section>
      </div>
    </div>
  </main>;
}
