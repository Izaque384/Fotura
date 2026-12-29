"use client";
import { ActionFeedback } from "./PanelKit";
import { PanelButton } from "../components/PanelKit";
import { useEffect, useEffectEvent, useState, useRef } from "react";
import { createClient } from "../../lib/supabase-client";
import {
  blankStudio,
  validation,
  studioData,
  type StudioPage,
  type Work,
} from "../../lib/portfolio";
import { Portfolio } from "./Portfolio";
import { CloseIcon } from "./FoturaIcons";
import StudioHeader from "./StudioHeader";
import s from "./portfolio.module.css";

const description = "Escolha os trabalhos e contatos que deseja exibir. Os links dos clientes ficam privados.";

export function PortfolioEditor({
  sample,
  standalone = false,
}: {
  standalone?: boolean;
  sample?: { profile: StudioPage; works: Work[] };
}) {
  const [p, update] = useState(sample?.profile ?? blankStudio);
  const [list, setList] = useState(sample?.works ?? []);
  const [studio,setStudio]=useState(false);
  const [published, setPublished] = useState("");
  const [ready, setReady] = useState(!!sample),
    [loading, busy] = useState(false),
    [notice, say] = useState(""),
    [consent, allow] = useState(false);
  const preview = useRef<HTMLDialogElement>(null);
  async function request(action: "load" | "publish" | "unpublish") {
    if (sample || loading) return;
    if (action === "publish") {
      const error = validation(studioData(p));
      if (error || !consent) {
        say(error || "Confirme a autorização para publicar.");
        return;
      }
    }
    busy(true);
    say("");
    try {
      const { data } = await createClient().auth.getSession();
      if (!data.session) throw new Error("Entre na sua conta para continuar.");
      const r = await fetch("/api/portfolio", {
        method: action === "load" ? "GET" : "POST",
        headers: {
          Authorization: "Bearer " + data.session.access_token,
          "Content-Type": "application/json",
        },
        body:
          action === "load"
            ? undefined
            : JSON.stringify({ profile: p, consent, action }),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || "Não foi possível salvar.");
      if (action === "load") setList(result.works);
      if(action==="load")setStudio(result.studio===true);
      update(result.profile);
      setPublished(result.profile.published ? result.profile.slug : "");
      setReady(true);
      allow(false);
      say(
        action === "load"
          ? ""
          : action === "publish"
            ? "Portfólio publicado."
            : "Portfólio retirado do ar.",
      );
    } catch (e) {
      say(e instanceof Error ? e.message : "Tente novamente.");
    } finally {
      busy(false);
    }
  }
  const loadEditor = useEffectEvent(() => { void request("load"); });
  useEffect(() => {
    if (!standalone || sample) return;
    const timer = window.setTimeout(loadEditor, 0);
    return () => window.clearTimeout(timer);
  }, [standalone, sample]);
  const chosen = p.works.flatMap((key) => list.filter((f) => f.key === key));
  function field(
    key: keyof Pick<
      StudioPage,
      | "name"
      | "slug"
      | "bio"
      | "specialties"
      | "instagram"
      | "facebook"
      | "whatsapp"
    >,
    label: string,
    placeholder: string,
    maxLength: number,
  ) {
    const props = {
      placeholder,
      maxLength,
      value: p[key],
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => update({ ...p, [key]: e.target.value }),
    };
    return (
      <label>
        {label}
        {key === "bio" ? (
          <textarea rows={3} {...props} />
        ) : (
          <input {...props} />
        )}
      </label>
    );
  }
  return (
    <div className={s.editor}>
      {standalone ? (
        <StudioHeader title="Portfólio" description={description} />
      ) : (
        <><h2>Portfólio público</h2><p>{description}</p></>
      )}
      {!ready ? (
        <button
          type="button"
          onClick={() => request("load")}
          disabled={loading}
        >
          {loading ? "Carregando…" : "Configurar portfólio"}
        </button>
      ) : (
        <>
          {!sample && !studio && <p>{published?"Você pode editar esta publicação. Se retirá-la do ar, precisará do plano Studio para republicar.":"A publicação do portfólio está disponível no Studio."} <a href="/configuracoes?aba=planos&plano=studio">Ver planos</a></p>}
          {published && (
            <div className={s.live}>
              <a
                href={"/portfolio/" + published}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ver página publicada ↗
              </a>
              <button
                type="button"
                disabled={loading}
                onClick={() => request("unpublish")}
              >
                Retirar do ar
              </button>
            </div>
          )}
          <div className={standalone?"folio-layout":undefined}>
          {standalone && <aside className="folio-live" aria-label="Prévia ao vivo">
            <Portfolio profile={studioData(p)} works={chosen} preview />
          </aside>}
          <fieldset disabled={loading}>
            {standalone && <h3>01 · Identidade</h3>}
            {field("name", "Nome público", "Nome do estúdio", 80)}
            {field(
              "slug",
              "Endereço · foturax.com.br/portfolio/",
              "seu-estudio",
              48,
            )}
            {field(
              "specialties",
              "Especialidades",
              "Casamentos e retratos",
              130,
            )}
            {field(
              "bio",
              "Sobre o estúdio",
              "Conte um pouco sobre seu trabalho",
              450,
            )}
            {standalone && <h3>02 · Contatos</h3>}
            <div className={s.row}>
              {field("instagram", "Instagram", "@perfil", 40)}
              {field("facebook", "Facebook", "Nome de usuário", 60)}
            </div>
            {field(
              "whatsapp",
              "WhatsApp com DDI e DDD",
              "55 11 99999 9999",
              24,
            )}
            <h3>{`${standalone?"03 · ":""}Trabalhos · ${chosen.length}/12`}</h3>
            <p>
              Selecione na ordem de exibição. Só entram capas de entregas
              visíveis, sem senha e dentro do prazo. Alterações de capa ou
              título exigem nova seleção.
            </p>
            <div className={s.tiles}>
              {list.map((item) => {
                const index = p.works.indexOf(item.key);
                return (
                  <button
                    type="button"
                    key={item.key}
                    aria-pressed={index !== -1}
                    disabled={index < 0 && chosen.length >= 12}
                    onClick={() => {
                      allow(false);
                      update({
                        ...p,
                        works:
                          index < 0
                            ? p.works.concat(item.key)
                            : p.works.filter((k) => k !== item.key),
                      });
                    }}
                  >
                    <img src={item.image} alt="" loading="lazy" />
                    <span>
                      {index !== -1 ? index + 1 + ". " : ""}
                      {item.title}
                    </span>
                  </button>
                );
              })}
            </div>
            {!list.length && (
              <p>
                Nenhuma entrega disponível. Defina uma capa em um projeto
                elegível.
              </p>
            )}
            {!sample && (
              <label className={s.consent}>
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => allow(e.target.checked)}
                />
                Tenho autorização para publicar os títulos, capas e contatos
                selecionados.
              </label>
            )}
            <div className={standalone?"folio-dock":s.row}>
              <PanelButton
                type="button"
                disabled={!chosen.length}
                onClick={() => preview.current?.showModal()}
              >
                Visualizar portfólio
              </PanelButton>
              {!sample && (
                <PanelButton
                  type="button"
                  disabled={!studio && !published} primary className={s.primary}
                  onClick={() => request("publish")}
                >
                  {loading
                    ? "Aguarde…"
                    : published
                      ? "Atualizar publicação"
                      : "Publicar portfólio"}
                </PanelButton>
              )}
            </div>
          </fieldset></div>
        </>
      )}
      <ActionFeedback message={notice} tone={/não|falha|erro/i.test(notice)?"error":"success"}/>
      <dialog
        className={s.preview}
        ref={preview}
        aria-label="Prévia do portfólio"
      >
        <button
          type="button"
          className={s.back}
          onClick={() => preview.current?.close()}
        >
          <CloseIcon size={15} /> Voltar à edição
        </button>
        <Portfolio profile={studioData(p)} works={chosen} preview />
      </dialog>
    </div>
  );
}
