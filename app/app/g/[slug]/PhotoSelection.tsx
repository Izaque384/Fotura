import { useRef, useEffect } from "react";
import { CloseIcon } from "../../components/FoturaIcons";
import type { Foto, Meta } from "./gallery-types";
import css from "./viewer.module.css";

export const numberOf = (index: number) => String(index + 1).padStart(2, "0");
export function Heart({ active }: { active: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.7"
    >
      <path d="M20.6 5.4a5.5 5.5 0 0 0-7.8 0l-.8.8-.8-.8a5.52 5.52 0 0 0-7.8 7.8L12 21.5l8.6-8.3a5.5 5.5 0 0 0 0-7.8Z" />
    </svg>
  );
}

export function PhotoStrip({
  photos,
  index,
  open,
  indices,
}: {
  indices: number[] | null;
  photos: Foto[];
  index: number;
  open: (i: number) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current,
      active = el?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (el && active)
      el.scrollLeft +=
        active.getBoundingClientRect().left -
        el.getBoundingClientRect().left -
        (el.clientWidth - active.offsetWidth) / 2;
  }, [index]);
  // Window the thumbnails so large albums never request every file on open.
  const current = indices ? indices.indexOf(index) : index;
  const start = Math.max(
    0,
    Math.min(current - 15, (indices?.length ?? photos.length) - 31),
  );
  const visible = indices
    ? indices.slice(start, start + 31)
    : photos.slice(start, start + 31).map((_, j) => start + j);
  return (
    <div ref={strip} className={css.strip}>
      {visible.map((i) => (
        <button
          key={photos[i].nome}
          aria-label={"Ver foto " + numberOf(i)}
          aria-current={index === i}
          onClick={() => open(i)}
        >
          <img
            src={photos[i].thumb || photos[i].url}
            alt=""
            draggable={false}
          />
        </button>
      ))}
    </div>
  );
}

type Props = {
  meta: Meta;
  photos: Foto[];
  chosen: string[];
  comments: Record<string, string>;
  busy: boolean;
  paying: boolean;
  review: boolean;
  setReview: (value: boolean) => void;
  remove: (name: string) => void;
  submit: () => void;
};
export function PhotoSelection({
  meta,
  photos,
  chosen,
  comments,
  busy,
  paying,
  review,
  setReview,
  remove,
  submit,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const total = chosen.length,
    limit = meta.limite;
  const extras =
    limit > 0 && meta.vendaExtrasAtiva ? Math.max(0, total - limit) : 0;
  const cost = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format((extras * (meta.precoFotoExtraCentavos ?? 0)) / 100);
  useEffect(() => {
    const dialog = ref.current;
    if (review && total) dialog?.showModal();
    else dialog?.close();
  }, [review, total]);
  const byName = review ? new Map(photos.map((f, i) => [f.nome, i])) : null;
  return (
    <div className={css.page}>
      <div className={css.dock}>
        <div role="status">
          <strong>
            {`${total} ${total === 1 ? "escolhida" : "escolhidas"}`}
          </strong>
          <small>
            {extras
              ? extras + (extras === 1 ? " extra" : " extras") + " · " + cost
              : limit
                ? total + " de " + limit + (limit===1?" incluída":" incluídas")
                : null}
          </small>
        </div>
        <button
          data-panel-action="primary" className={css.primary}
          onClick={() => setReview(true)}
          disabled={busy}
        >
          Revisar seleção
        </button>
      </div>
      <dialog
        className={css.modal}
        ref={ref}
        aria-labelledby="review-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) setReview(false);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && !busy) setReview(false);
        }}
      >
        {review && (
          <div className={css.sheet}>
            <button
              className={css.close}
              disabled={busy}
              aria-label="Fechar"
              onClick={() => setReview(false)}
            >
              <CloseIcon />
            </button>
            <h2 id="review-title">Revise sua seleção</h2>
            <p>
              {`${total} de ${photos.length} ${photos.length===1?"foto":"fotos"}${limit > 0 ? " · " + limit + " no pacote" : ""}`}
            </p>
            {[...chosen].sort((a,b)=>(byName?.get(a)??Infinity)-(byName?.get(b)??Infinity)).map((name) => {
              const i = byName?.get(name),
                f = i === undefined ? null : photos[i];
              const title = i === undefined ? name : "Foto " + numberOf(i);
              return (
                <div key={name} className={css.line}>
                  {f && <img src={f.thumb || f.url} alt="" loading="lazy" />}
                  <div>
                    {title}
                    <small>{comments[name]}</small>
                  </div>
                  <button
                    disabled={busy}
                    aria-label={"Retirar " + title.toLowerCase()}
                    onClick={() => {
                      remove(name);
                      if (total === 1) setReview(false);
                    }}
                  >
                    <CloseIcon />
                  </button>
                </div>
              );
            })}
            {extras > 0 && (
              <div className={css.summary}>
                <span>
                  {extras}{" "}
                  {extras === 1 ? "foto adicional" : "fotos adicionais"} a {((meta.precoFotoExtraCentavos ?? 0)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})} cada
                </span>
                <strong>{cost}</strong>
              </div>
            )}
            <p>{extras?"Pagamento direto ao fotógrafo. Ele confere o PIX em até 1 dia útil. As extras estarão disponíveis na publicação das finais.":"Depois de finalizar, não será possível alterar a seleção."}</p>
            <button data-panel-action="primary" className={css.primary} onClick={submit} disabled={busy}>
              {paying
                ? "Abrindo pagamento…"
                : busy
                  ? "Enviando…"
                  : extras
                    ? "Pagar com PIX"
                    : "Finalizar seleção"}
            </button>
            <button data-panel-action="secondary" disabled={busy} onClick={() => setReview(false)}>
              Continuar escolhendo
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}
