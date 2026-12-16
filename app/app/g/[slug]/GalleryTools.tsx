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
                  onError={(e) => {
                    if (!e.currentTarget.dataset.retry) {
                      e.currentTarget.dataset.retry = "1";
                      e.currentTarget.src = f.thumb || f.url;
                    }
                  }}
                  key={f.nome}
                />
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
                <span>Foto {numberOf(index)}</span>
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

type Progress = { last: number; opened: number[]; time: number };
function read(key: string, total: number): Progress | null {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "null");
    if (
      !data ||
      !Number.isInteger(data.last) ||
      data.last < 0 ||
      data.last >= total ||
      !Array.isArray(data.opened) ||
      !(Date.now() - data.time < 30 * 86400000)
    ) {
      localStorage.removeItem(key);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}
// Store only positions. Invalidate them when the ordered file list changes.
function fingerprint(photos: Foto[]) {
  let hash = 2166136261;
  for (const f of photos)
    for (const char of f.nome + "\n")
      hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash.toString(36);
}
export function Resume({
  album,
  photos,
  current,
  chosen,
  open,
}: {
  album: string;
  photos: Foto[];
  current: number | null;
  chosen: number;
  open: (i: number) => void;
}) {
  const key = "ft-position-v1:" + album;
  const [previous, restore] = useState<Progress | null>(null);
  const progress = useRef<Progress | null>(null);
  const storage = useRef("");
  useEffect(() => {
    const id = key + ":" + fingerprint(photos);
    if (id === storage.current) return;
    storage.current = id;
    const saved = read(id, photos.length);
    progress.current = saved;
    const timer = requestAnimationFrame(() => restore(saved));
    return () => {
      cancelAnimationFrame(timer);
      storage.current = "";
    };
  }, [key, photos]);
  useEffect(() => {
    if (current === null || !photos[current]) return;
    const opened = new Set(progress.current?.opened);
    opened.add(current);
    const data = {
      last: current,
      opened: Array.from(opened),
      time: Date.now(),
    };
    progress.current = data;
    try {
      localStorage.setItem(storage.current, JSON.stringify(data));
    } catch {}
    const timer = requestAnimationFrame(() => restore(null));
    return () => cancelAnimationFrame(timer);
  }, [current, photos]);
  if (!previous || current !== null || !photos[previous.last]) return null;
  return (
    <div className={s.resume}>
      <button
        onClick={() => {
          restore(null);
          open(previous.last);
        }}
      >
        <span>
          <strong>Continuar da foto {numberOf(previous.last)}</strong>
          <small>
            {previous.opened.length} de {photos.length} abertas neste navegador
            {chosen ? " · " + chosen + " escolhidas" : ""}
          </small>
        </span>
        <ChevronRightIcon />
      </button>
      <button
        aria-label="Esquecer posição"
        onClick={() => {
          restore(null);
          progress.current = null;
          try {
            localStorage.removeItem(storage.current);
          } catch {}
        }}
      >
        <CloseIcon size={16} />
      </button>
    </div>
  );
}
