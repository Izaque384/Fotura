"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDownIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  GridIcon,
  ImageIcon,
} from "../components/FoturaIcons";
import css from "./preview.module.css";

const cover = "/hero/casamento-por-do-sol.webp";
const photos = [
  ["1647900748342-7631ef9c9429", "Detalhe do buquê de rosas"],
  ["1519741497674-611481863552", "Flores à contraluz"],
  ["1764593823886-6cd9af7f8a5c", "Primeira dança sob as luzes"],
  ["1777312379304-e958accc0fa9", "Casal no jardim"],
  ["1511285560929-80b456fea0bc", "Saída dos noivos com balões"],
  ["1780291116326-36096428e499", "Retrato em preto e branco"],
  ["", "Noivos ao pôr do sol"],
].map(([ref, alt], id) => ({
  id,
  alt,
  number: String(id + 1).padStart(2, "0"),
  src: ref
    ? "https://images.unsplash.com/photo-" +
      ref +
      "?auto=format&fit=crop&w=1500&q=88"
    : cover,
  height: id === 3 || id === 5 ? 2250 : 1000,
}));
const included = 3;
const price = 15;
type Panel = "view" | "review" | "compare" | "sent" | "delivery" | "options";
function Heart({ active }: { active: boolean }) {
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

export default function GalleryPilot() {
  const [chosen, setChosen] = useState<number[]>([]);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [favorites, setFavorites] = useState(false);
  const [dense, setDense] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [current, setCurrent] = useState(0);
  const [pair, setPair] = useState<number[] | null>(null);
  const [zoom, setZoom] = useState(false);
  const [comment, setComment] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const [sent, setSent] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<number | null>(null);
  const grid = useRef<HTMLElement>(null);
  const total = chosen.length;
  const extras = Math.max(0, total - included);
  const cost = "R$ " + extras * price + ",00";
  const locked = delivery || sent;
  const visible = photos.filter((p) => !favorites || chosen.includes(p.id));
  const photo = photos[current];

  useEffect(() => {
    const element = dialog.current;
    if (!element || !panel) return;
    element.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = old;
    };
  }, [panel]);

  function toggle(id: number) {
    if (locked) return;
    const next = chosen.includes(id)
      ? chosen.filter((n) => n !== id)
      : [...chosen, id];
    if (!next.length) setFavorites(false);
    setChosen(next);
  }
  function view(id: number) {
    setCurrent(id);
    setZoom(false);
    setComment(false);
    setPanel("view");
  }
  function step(delta: number) {
    const index = visible.findIndex((p) => p.id === current);
    const next =
      index === -1
        ? (visible.find((p) => p.id > current) ?? visible[0])
        : visible[(index + delta + visible.length) % visible.length];
    if (next) view(next.id);
  }
  function close() {
    setPanel(null);
    setPair(null);
    setComment(false);
    setZoom(false);
  }
  function switchMode() {
    setDelivery(!delivery);
    setFavorites(false);
    close();
  }
  function favorite(id: number) {
    const active = chosen.includes(id);
    return (
      <button
        className={css.heart}
        aria-label={
          (active ? "Remover da seleção" : "Selecionar foto") +
          " " +
          photos[id].number
        }
        aria-pressed={active}
        onClick={() => toggle(id)}
      >
        <Heart active={active} />
      </button>
    );
  }
  function reviewButton() {
    return (
      <button className={css.primary} onClick={() => setPanel("review")}>
        Revisar seleção
      </button>
    );
  }

  return (
    <main className={css.page}>
      <header className={css.hero}>
        <div className={css.top}>
          <span>Studio Aurora</span>
          <button onClick={() => setPanel("options")}>
            Prévia · {delivery ? "Entrega" : "Seleção"}{" "}
            <span aria-hidden="true">▾</span>
          </button>
        </div>
        <div className={css.headline}>
          <p>Casamento &nbsp; / &nbsp; 12 de setembro de 2026</p>
          <h1>Marina &amp; Rafael</h1>
          <button
            onClick={() =>
              grid.current?.scrollIntoView({
                behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "instant"
                  : "smooth",
              })
            }
          >
            <ArrowDownIcon size={17} />
            {delivery ? "Ver entrega" : "Ver fotografias"}
          </button>
        </div>
      </header>
      <section className={css.collection} ref={grid} aria-label="Fotografias">
        <div className={css.intro}>
          <div>
            <h2>
              {delivery
                ? "Entrega final"
                : sent
                  ? "Seleção enviada"
                  : "Suas fotografias"}
            </h2>
            <p>
              {delivery
                ? "Suas fotos estão prontas."
                : sent
                  ? "Você concluiu a simulação. Nenhuma seleção foi enviada ao estúdio."
                  : "Escolha 3 fotos do seu pacote. Cada foto extra custa R$ 15,00."}
            </p>
          </div>
          {delivery ? (
            <button
              className={css.primary}
              onClick={() => setPanel("delivery")}
            >
              Baixar todas
            </button>
          ) : (
            <div className={css.tabs}>
              <button
                aria-pressed={!favorites}
                onClick={() => setFavorites(false)}
              >
                Todas · {photos.length}
              </button>
              <button
                aria-pressed={favorites}
                onClick={() => setFavorites(true)}
              >
                Escolhidas · {total}
              </button>
            </div>
          )}
        </div>
        <div className={css.tools}>
          <span>
            {pair
              ? "Toque em duas fotos para comparar"
              : visible.length +
                " " +
                (visible.length === 1 ? "fotografia" : "fotografias")}
          </span>
          {pair ? (
            <button onClick={() => setPair(null)}>Cancelar</button>
          ) : (
            <>
              {visible.length > 1 && (
                <button onClick={() => setPair([])}>
                  <span className={css.split} aria-hidden="true" />
                  Comparar
                </button>
              )}
              <button
                title="Alternar tamanho das fotos"
                aria-label="Grade compacta"
                aria-pressed={dense}
                onClick={() => setDense(!dense)}
              >
                <GridIcon size={20} />
              </button>
            </>
          )}
        </div>
        {!visible.length && (
          <div className={css.empty}>
            <Heart active={false} />
            <p>Toque no coração de uma foto para vê-la aqui.</p>
            <button onClick={() => setFavorites(false)}>
              Ver todas as fotos
            </button>
          </div>
        )}
        <div className={css.gallery} data-dense={dense}>
          {visible.map((p) => (
            <div key={p.id} className={css.tile}>
              <button
                aria-label={
                  (pair ? "Comparar foto " : "Ampliar foto ") + p.number
                }
                className={css.open}
                onClick={() => {
                  if (!pair) return view(p.id);
                  const next = pair.includes(p.id) ? [] : [...pair, p.id];
                  setPair(next);
                  if (next.length === 2) setPanel("compare");
                }}
              >
                <img
                  width={1500}
                  height={p.height}
                  src={p.src}
                  alt={p.alt}
                  loading={p.id < 4 ? "eager" : "lazy"}
                />
              </button>
              {pair ? (
                <span className={css.badge}>
                  {pair.includes(p.id) ? "1" : "+"}
                </span>
              ) : !locked ? (
                favorite(p.id)
              ) : !delivery && chosen.includes(p.id) ? (
                <span className={css.badge}>
                  <CheckIcon />
                </span>
              ) : null}
            </div>
          ))}
        </div>
        <footer>
          Studio Aurora <span>Feito com Fotura</span>
        </footer>
      </section>
      {!locked && total > 0 && !pair && (
        <div className={css.dock}>
          <div role="status">
            <strong>
              {total} {total === 1 ? "escolhida" : "escolhidas"}
            </strong>
            <small>
              {extras
                ? extras +
                  " " +
                  (extras === 1 ? "extra" : "extras") +
                  " · " +
                  cost
                : total + " de " + included + " incluídas"}
            </small>
          </div>
          {reviewButton()}
        </div>
      )}
      {sent && !delivery && (
        <div className={css.dock}>
          <span>Simulação concluída</span>
          <button onClick={() => setSent(false)}>Retomar seleção</button>
        </div>
      )}

      <dialog
        ref={dialog}
        className={css.modal}
        data-panel={panel}
        aria-label={
          panel === "view"
            ? "Foto ampliada"
            : panel === "compare"
              ? "Comparação"
              : "Prévia da galeria"
        }
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onKeyDown={(e) => {
          if (
            panel !== "view" ||
            e.target instanceof HTMLTextAreaElement ||
            zoom
          )
            return;
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <button className={css.close} aria-label="Fechar" onClick={close}>
          <CloseIcon size={22} />
        </button>
        {panel === "view" && (
          <div className={css.viewer}>
            <div className={css.viewerTop}>
              Marina &amp; Rafael <span>Foto {photo.number}</span>
            </div>
            <button
              className={css.stage}
              aria-label={zoom ? "Reduzir foto" : "Ampliar detalhe"}
              data-zoom={zoom}
              onTouchStart={(e) => {
                touch.current =
                  e.touches.length === 1 ? e.touches[0].clientX : null;
              }}
              onTouchEnd={(e) => {
                if (touch.current !== null && !zoom) {
                  const dx = e.changedTouches[0].clientX - touch.current;
                  if (Math.abs(dx) > 55) step(dx < 0 ? 1 : -1);
                }
                touch.current = null;
              }}
              onClick={() => setZoom(!zoom)}
            >
              <img src={photo.src} alt={photo.alt} />
            </button>
            {visible.length > 1 && !zoom && (
              <>
                <button
                  className={css.prev}
                  aria-label="Foto anterior"
                  onClick={() => step(-1)}
                >
                  <ChevronLeftIcon size={24} />
                </button>
                <button
                  className={css.next}
                  aria-label="Próxima foto"
                  onClick={() => step(1)}
                >
                  <ChevronRightIcon size={24} />
                </button>
              </>
            )}
            <div className={css.viewerBottom}>
              {comment && (
                <textarea
                  maxLength={500}
                  aria-label="Comentário da foto"
                  placeholder="Anote um detalhe para o fotógrafo"
                  value={notes[current] ?? ""}
                  onChange={(e) =>
                    setNotes({ ...notes, [current]: e.target.value })
                  }
                />
              )}
              <div className={css.actions}>
                {delivery ? (
                  <button onClick={() => setPanel("delivery")}>
                    Baixar foto
                  </button>
                ) : (
                  !sent && (
                    <>
                      <button
                        aria-expanded={comment}
                        onClick={() => setComment(!comment)}
                      >
                        {comment
                          ? "Concluir comentário"
                          : notes[current]
                            ? "Editar comentário"
                            : "Comentar"}
                      </button>
                      <button
                        onClick={() => toggle(current)}
                        aria-pressed={chosen.includes(current)}
                      >
                        <Heart active={chosen.includes(current)} />
                        {chosen.includes(current) ? "Escolhida" : "Escolher"}
                      </button>
                    </>
                  )
                )}
              </div>
              <div className={css.strip}>
                {visible.map((p) => (
                  <button
                    key={p.id}
                    aria-label={"Ver foto " + p.number}
                    aria-current={current === p.id}
                    onClick={() => view(p.id)}
                  >
                    <img src={p.src} alt="" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {panel === "compare" && (
          <div className={css.comparison}>
            {pair?.map((id) => (
              <div key={id}>
                <img src={photos[id].src} alt={photos[id].alt} />
                <div>
                  Foto {photos[id].number} {!locked && favorite(id)}
                </div>
              </div>
            ))}
          </div>
        )}
        {panel === "review" && (
          <div className={css.sheet}>
            <h2>Revise sua seleção</h2>
            <p>
              {total} de {photos.length} fotos · {included} incluídas no pacote
            </p>
            {chosen.map((id) => (
              <div className={css.line} key={id}>
                <img src={photos[id].src} alt={photos[id].alt} />
                <div>
                  Foto {photos[id].number}
                  <small>{notes[id]}</small>
                </div>
                <button
                  aria-label={"Retirar foto " + photos[id].number}
                  onClick={() => {
                    toggle(id);
                    if (total === 1) close();
                  }}
                >
                  <CloseIcon />
                </button>
              </div>
            ))}
            <div className={css.summary}>
              <span>
                {extras} {extras === 1 ? "foto adicional" : "fotos adicionais"}
              </span>
              <strong>{cost}</strong>
            </div>
            <p>Prévia local. Nada será enviado ou cobrado.</p>
            <button
              className={css.primary}
              onClick={() => {
                setSent(true);
                setPanel("sent");
              }}
            >
              Simular confirmação
            </button>
            <button onClick={close}>Continuar escolhendo</button>
          </div>
        )}
        {panel === "sent" && (
          <div className={css.sheet}>
            <CheckIcon size={32} />
            <h2>Seleção concluída</h2>
            <p>
              Esta é uma simulação. Suas escolhas ficam nesta página até você
              recarregar.
            </p>
            <button className={css.primary} onClick={switchMode}>
              Ver prévia da entrega
            </button>
            <button onClick={close}>Voltar à galeria</button>
          </div>
        )}
        {panel === "delivery" && (
          <div className={css.sheet}>
            <ImageIcon size={30} />
            <h2>Entrega de demonstração</h2>
            <p>
              O download está desativado nesta prévia. Nenhum arquivo será
              transferido.
            </p>
            <button className={css.primary} onClick={close}>
              Voltar à entrega
            </button>
          </div>
        )}
        {panel === "options" && (
          <div className={css.sheet}>
            <h2>Prévia da galeria</h2>
            <p>
              Teste as escolhas e a entrega com fotos de exemplo. Os comentários
              e a seleção são temporários.
            </p>
            <button className={css.primary} onClick={switchMode}>
              {delivery ? "Ver seleção" : "Ver entrega final"}
            </button>
            <button
              onClick={() => {
                setChosen([]);
                setNotes({});
                setSent(false);
                setFavorites(false);
                setDelivery(false);
                close();
              }}
            >
              Recomeçar demonstração
            </button>
          </div>
        )}
      </dialog>
    </main>
  );
}
