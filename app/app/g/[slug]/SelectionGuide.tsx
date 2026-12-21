"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ChevronRightIcon } from "../../components/FoturaIcons";

type Rect = { top: number; left: number; width: number; height: number };

export default function SelectionGuide({
  open, step, selectRef, photoRef, onNext, onClose,
}: {
  open: boolean;
  step: 1 | 2;
  selectRef: RefObject<HTMLButtonElement | null>;
  photoRef: RefObject<HTMLImageElement | null>;
  onNext: () => void;
  onClose: () => void;
}) {
  const [rect, setRect] = useState<Rect | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) { setRect(null); return; }
    let raf = 0;
    let active = true;
    const getTarget = () => step === 1 ? selectRef.current : photoRef.current?.closest<HTMLElement>("article.gc-card") ?? photoRef.current;
    const target = getTarget();
    if (target) target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!active) return;
        const node = getTarget();
        if (!node) { setRect(null); return; }
        const r = node.getBoundingClientRect();
        setRect({
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
        });
      });
    };
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (target) observer?.observe(target);
    const grid = photoRef.current?.closest(".gc-grid");
    if (grid) observer?.observe(grid);
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    const exit = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", exit);
    return () => {
      active = false;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("keydown", exit);
    };
  }, [open, step, selectRef, photoRef]);

  if (!open) return null;
  return <div className="gc-tour" role="dialog" aria-modal="true" aria-label="Guia rápido de seleção de fotos" onPointerDown={e => e.stopPropagation()}>
    {rect && <div className="gc-tour-spotlight" style={{
      top: step === 1 ? Math.max(6, rect.top - 6) : rect.top,
      left: step === 1 ? Math.max(6, rect.left - 6) : rect.left,
      width: step === 1 ? rect.width + 12 : rect.width,
      height: step === 1 ? rect.height + 12 : rect.height,
      borderRadius: step === 1 ? "50%" : "0px",
      transition: step === 2 ? "none" : undefined,
    }} />}
    <div className={"gc-tour-card gc-tour-step-" + step}>
      <div className="gc-tour-progress">
        <span>{`PASSO ${step} DE 2`}</span>
        <div aria-hidden="true"><i className="on" /><i className={step === 2 ? "on" : ""} /></div>
      </div>
      <h2>{step === 1 ? "Escolha suas fotos favoritas" : "Amplie e comente"}</h2>
      <p>{step === 1
        ? "Toque no coração de cada foto que deseja selecionar. Quando terminar, use “Revisar seleção”."
        : "Toque na foto para vê-la ampliada e, se quiser, deixe um comentário para o fotógrafo."}</p>
      <div className="gc-tour-actions">
        <button type="button" className="gc-tour-skip" onClick={onClose}>Pular</button>
        <button type="button" className="gc-tour-next" onClick={onNext}>
          {step === 1 ? "Próximo" : "Concluir"} <span><ChevronRightIcon size={16} /></span>
        </button>
      </div>
    </div>
  </div>;
}
