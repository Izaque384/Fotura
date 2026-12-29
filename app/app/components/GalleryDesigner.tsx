"use client";
import { useState } from "react";
import { defaults, type Appearance } from "../../lib/gallery-appearance";
import type { ProjectEvent } from "../../lib/project-event";
import { heroPresetDataUrl } from "../../lib/gallery-hero";
import PublicProjectHero from "./PublicProjectHero";
import s from "./designer.module.css";

type Props = {
  value: Appearance;
  change: (value: Appearance) => void;
  title: string;
  cover: string | null;
  event: ProjectEvent;
  photos: string[];
  design:boolean; crop:boolean;
  photo?: boolean;
  studio?: string;
  variant?: "minimal" | "premium" | "tech" | null;
  color?: string;
};
export function GalleryDesigner({
  value: v,
  change,
  title,
  cover,
  event,
  photos,
  design,crop,photo = true,
  studio,
  variant,
  color,
}: Props) {
  const [mobile, setMobile] = useState(false);
  const set = (key: keyof Appearance, val: number | string) =>
    change({ ...v, [key]: val });
  function range(
    key: keyof Appearance,
    label: string,
    min: number,
    max: number,
    unit = "%",
  ) {
    return (
      <label>
        {label}
        <output>
          {v[key]}
          {unit}
        </output>
        <input
          type="range" disabled={!crop && ["shade","x","y"].includes(key)}
          min={min}
          max={max}
          value={v[key]}
          onChange={(e) => set(key, Number(e.target.value))}
        />
      </label>
    );
  }
  const columns = mobile ? v.mobile : v.columns;
  const images = photos.filter(Boolean);
  return (
    <section className={s.design} aria-label="Personalizar galeria">
      <div className={s.head}>
        <h3>Aparência da galeria</h3>
        <button type="button" onClick={() => change({ ...defaults,...(!design?{font:v.font,height:v.height,align:v.align}:{}),...(!crop?{shade:v.shade,x:v.x,y:v.y}:{}) })}>
          Restaurar padrão
        </button>
      </div>
      {!crop && <p>{!design?"Fonte, alinhamento e altura da capa a partir do Essencial. ":""}Enquadramento e escurecimento a partir do Profissional. <a href="/configuracoes?aba=planos">Ver planos</a></p>}
      {!photo && (
        <p>
          A foto de capa está desativada no perfil ou indisponível no plano
          atual. O enquadramento será aplicado quando a foto estiver ativa.
        </p>
      )}
      <div className={s.switcher}>
        {["Computador", "Celular"].map((name, i) => (
          <button
            type="button"
            key={name}
            aria-pressed={mobile === !!i}
            onClick={() => setMobile(!!i)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className={s.sample} data-mobile={mobile}>
        <PublicProjectHero
          preview
          miniature={mobile ? "phone" : "desktop"}
          title={title || "Nome do projeto"}
          studioName={studio || "Seu estúdio"}
          variant={variant}
          color={color || "#363344"}
          imageUrl={
            photo && cover
              ? cover
              : variant
                ? heroPresetDataUrl(color || "#F0EDF7", variant)
                : null
          }
          event={event}
          appearance={v}
          description={null}
        />
        <div className={s.strip}>
          {title || "Seu projeto"}
          <span>Prévia</span>
        </div>
        <div
          className={s.grid}
          style={{
            gridTemplateColumns: "repeat(" + columns + ",minmax(0,1fr))",
            gap: v.gap * (mobile ? 0.48 : 0.32),
          }}
        >
          {Array.from({ length: columns }, (_, i) => (
            <div key={i}>
              {[0, 1].map((j) => (
                <div
                  key={j}
                  style={{
                    height: ((i + j) % 2 ? 56 : 32) + "px",
                    marginBottom: v.gap * (mobile ? 0.48 : 0.32),
                    backgroundImage: images.length
                      ? 'url("' +
                        images[(i + j * columns) % images.length] +
                        '")'
                      : undefined,
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <small>
        Simulação da grade com capas disponíveis. O formato das fotos define a
        composição final.
      </small>
      <div className={s.controls}>
        <label>
          Alinhamento
          <select disabled={!design}
            value={v.align}
            onChange={(e) => set("align", e.target.value)}
          >
            <option value="inherit">Seguir perfil</option>
            <option value="left">Esquerda</option>
            <option value="center">Centro</option>
            <option value="right">Direita</option>
          </select>
        </label>
        <label>
          Tipografia
          <select disabled={!design} value={v.font} onChange={(e) => set("font", e.target.value)}>
            <option value="editorial">Bodoni Moda</option>
            <option value="classic">Georgia</option>
            <option value="sora">Sora</option>
          </select>
        </label>
        <label>
          Altura da capa
          <select disabled={!design}
            value={v.height}
            onChange={(e) => set("height", Number(e.target.value))}
          >
            <option value="0">Automática</option>
            {[40, 55, 70, 85, 100].map((n) => (
              <option key={n} value={n}>
                {n}% da tela
              </option>
            ))}
          </select>
        </label>
        {range("shade", "Escurecimento extra", 0, 65)}
        {range("x", "Foco horizontal", 0, 100)}
        {range("y", "Foco vertical", 0, 100)}
        {range("columns", "Colunas no computador", 2, 6, "")}
        {range("mobile", "Colunas no celular", 1, 3, "")}
        {range("gap", "Entre fotos", 0, 16, " px")}
      </div>
    </section>
  );
}
