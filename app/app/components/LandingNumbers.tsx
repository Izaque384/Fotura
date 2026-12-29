"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "../../lib/i18n";

const copy = {
  pt: ["Histórias que já passaram", "pelo Fotura.", "Cada fotografia representa uma história que merece ser compartilhada.", "Fotografias armazenadas", "Galerias criadas", "Downloads solicitados"],
  en: ["Stories shared", "through Fotura.", "Every photograph tells a story worth sharing.", "Photos stored", "Galleries created", "Downloads requested"],
  es: ["Historias que ya pasaron", "por Fotura.", "Cada fotografía cuenta una historia que merece ser compartida.", "Fotografías almacenadas", "Galerías creadas", "Descargas solicitadas"],
};

export default function LandingNumbers({ locale }: { locale: Locale }) {
  const section = useRef<HTMLElement>(null);
  const [values, setValues] = useState([4700, 40, 600]); // Verified 29 Dec 2026
  const [progress, setProgress] = useState(1);
  const [title, emphasis, intro, ...labels] = copy[locale];
  const format = new Intl.NumberFormat(locale === "en" ? "en-US" : "pt-BR");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/landing-numbers", { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (Array.isArray(data) && data.length === 3 && data.every(n => Number.isSafeInteger(n) && n >= 0))
          setValues(data);
      }).catch(() => { /* Keep the verified snapshot when offline. */ });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!section.current || !window.IntersectionObserver || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    setProgress(0);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const elapsed = Math.min(1, Math.max(0, (now - start) / 1100));
        setProgress(1 - (1 - elapsed) ** 3);
        if (elapsed < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, { threshold: 0.15 });
    observer.observe(section.current);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  return <section ref={section} className="lp2-numbers" aria-labelledby="numbers-title">
    <h2 id="numbers-title">{title} <em>{emphasis}</em></h2>
    <p>{intro}</p>
    <dl>{values.map((value, i) => <div key={labels[i]}>
      <dt>{labels[i]}</dt>
      <dd><span aria-hidden="true">+{format.format(Math.floor(value * progress))}</span>
        <span className="lp2-number-label">+{format.format(value)}</span></dd>
    </div>)}</dl>
  </section>;
}
