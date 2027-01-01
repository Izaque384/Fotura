"use client";
import { useEffect, useRef, useState } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
} from "../../components/FoturaIcons";
import { Heart, numberOf } from "./PhotoSelection";
import type { Foto } from "./gallery-types";
import s from "./tools.module.css";

export function CompareIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden
    >
      <rect x="2" y="5" width="8" height="14" rx="1.5" />
      <rect x="14" y="5" width="8" height="14" rx="1.5" />
    </svg>
  );
}
type PairProps = {
  photos: Foto[];
  initial: number;
  src: (f: Foto) => string;
  selected: string[];
  toggle?: (name: string) => void;
  close: () => void;
  notice?: string;
};
export function Compare({
  photos,
  initial,
  src,
  selected,
  toggle,
  close,
  notice,
}: PairProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pair, pick] = useState([initial, (initial + 1) % photos.length]);
  const [zoom, scale] = useState(1);
  const [pan, move] = useState([0, 0]);
  const drag = useRef<number[] | null>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  function reset(n: number) {
    scale(n);
    move([0, 0]);
  }
  function replace(side: number, direction: number) {
    const next = pair.slice();
    do {
      next[side] = (next[side] + direction + photos.length) % photos.length;
    } while (next[side] === pair[1 - side]);
    pick(next);
  }
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-label="Comparar fotografias"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className={s.top}>
        <span>
          <CompareIcon />
          Comparar
        </span>
        <div>
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              aria-label={"Zoom " + n + "x"}
              aria-pressed={zoom === n}
              onClick={() => reset(n)}
            >
              {n}×
            </button>
          ))}
        </div>
        <button aria-label="Fechar comparação" onClick={close}>
          <CloseIcon />
        </button>
      </div>
      <div className={s.pair}>
        {pair.map((index, side) => {
          const f = photos[index];
          if (!f) return null;
          const active = selected.includes(f.nome);
          return (
            <section
              key={side}
              aria-label={side ? "Segunda foto" : "Primeira foto"}
            >
              <div
                className={s.frame}
                data-zoom={zoom > 1}
                onPointerDown={(e) => {
                  if (zoom === 1) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = [e.clientX, e.clientY, ...pan];
                }}
                onLostPointerCapture={() => (drag.current = null)}
                onPointerMove={(e) => {
                  if (
                    !drag.current ||
                    !e.currentTarget.hasPointerCapture(e.pointerId)
                  )
                    return;
                  const [x, y, a, b] = drag.current,
                    limit = (zoom - 1) * 50;
                  const clamp = (n: number) =>
                    Math.min(limit, Math.max(-limit, n));
                  move([
                    clamp(
                      a + (100 * (e.clientX - x)) / e.currentTarget.clientWidth,
                    ),
                    clamp(
                      b +
                        (100 * (e.clientY - y)) / e.currentTarget.clientHeight,
                    ),
                  ]);
                }}
              >
                <img
                  src={src(f)}
                  alt={"Foto " + numberOf(index)}
                  draggable={false}
                  style={{
                    transform:
                      "translate(" +
                      pan[0] +
                      "%," +
                      pan[1] +
                      "%) scale(" +
                      zoom +
                      ")",
                  }}
                  onError={e=>{
                    e.currentTarget.style.visibility="hidden";
                    (e.currentTarget.nextElementSibling as HTMLButtonElement).hidden=false;
                  }}
                  onLoad={e=>{e.currentTarget.style.visibility="visible"}}
                  key={f.nome}
                />
                <button key={"retry-"+f.nome} type="button" hidden
                  style={{position:"absolute",inset:0,margin:"auto",height:"fit-content"}}
                  onClick={e=>{
                    e.stopPropagation();
                    e.currentTarget.hidden=true;
                    (e.currentTarget.previousElementSibling as HTMLImageElement).src=src(f);
                  }}>Prévia indisponível. Tentar novamente</button>
              </div>
              <div className={s.controls}>
                {photos.length > 2 && (
                  <button
                    aria-label={"Anterior na posição " + (side + 1)}
                    onClick={() => replace(side, -1)}
                  >
                    <ChevronLeftIcon />
                  </button>
                )}
                <span>{`Foto ${numberOf(index)}`}</span>
                {toggle && (
                  <button
                    aria-pressed={active}
                    aria-label={
                      (active ? "Retirar" : "Escolher") +
                      " foto " +
                      numberOf(index)
                    }
                    onClick={() => toggle(f.nome)}
                  >
                    <Heart active={active} />
                  </button>
                )}
                {photos.length > 2 && (
                  <button
                    aria-label={"Próxima na posição " + (side + 1)}
                    onClick={() => replace(side, 1)}
                  >
                    <ChevronRightIcon />
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <div className={s.hint} role="status">
        {notice ||
          (zoom > 1
            ? "Arraste uma foto para mover as duas."
            : "O zoom se aplica às duas fotos.")}
      </div>
    </dialog>
  );
}
