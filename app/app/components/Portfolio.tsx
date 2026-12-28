"use client";
import { useRef, useState } from "react";
import { ArrowRightIcon, CloseIcon } from "./FoturaIcons";
import { publicCoverFont } from "./PublicProjectHero";
import type { StudioPage, Work } from "../../lib/portfolio";
import s from "./portfolio.module.css";
export function Portfolio({
  profile: p,
  works,
  preview = false,
}: {
  profile: StudioPage;
  works: Work[];
  preview?: boolean;
}) {
  const [current, setCurrent] = useState<Work | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const name = p.name || "Seu estúdio";
  const links = [
    [
      "Instagram",
      p.instagram
        ? "https://instagram.com/" + encodeURIComponent(p.instagram)
        : "",
    ],
    [
      "Facebook",
      p.facebook
        ? "https://facebook.com/" + encodeURIComponent(p.facebook)
        : "",
    ],
  ];
  const contact = p.whatsapp && (
    <a
      className={s.contact}
      href={
        preview ? undefined : "https://wa.me/" + encodeURIComponent(p.whatsapp)
      }
      rel="noopener noreferrer"
      target="_blank"
    >
      WhatsApp <ArrowRightIcon size={16} />
    </a>
  );
  return (
    <article className={s.folio + " " + publicCoverFont.variable}>
      <div className={s.mast}>
        <strong>{name}</strong>
        {contact}
      </div>
      <div className={s.intro}>
        <div>
          <small>{p.specialties || "Fotografia"}</small>
          <h1>{name}</h1>
        </div>
        <p>{p.bio}</p>
      </div>
      <div className={s.works}>
        {works.map((item, i) => (
          <button
            type="button"
            key={item.key}
            onClick={() => {
              setCurrent(item);
              dialog.current?.showModal();
            }}
          >
            <div>
              <img
                src={item.image}
                alt=""
                loading={i > 1 ? "lazy" : "eager"}
                onError={(e) => {
                  e.currentTarget.hidden = true;
                }}
              />
              <span>Ver trabalho</span>
            </div>
            <strong>{item.title}</strong>
            <small>{String(i + 1).padStart(2, "0")}</small>
          </button>
        ))}
      </div>
      <footer>
        <strong>{name}</strong>
        {links.map(
          ([label, url]) =>
            url && (
              <a
                key={label}
                target="_blank"
                rel="noopener noreferrer"
                href={preview ? undefined : url}
              >
                {label}
              </a>
            ),
        )}
        {contact}
      </footer>
      <dialog
        ref={dialog}
        className={s.art}
        aria-label={current?.title || "Fotografia"}
        onClick={() => dialog.current?.close()}
      >
        <button type="button" aria-label="Fechar foto">
          <CloseIcon />
        </button>
        {current && (
          <>
            <img src={current.image} alt={current.title} />
            <p>{current.title}</p>
          </>
        )}
      </dialog>
    </article>
  );
}
