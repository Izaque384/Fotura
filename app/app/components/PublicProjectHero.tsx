import type {Appearance} from "../../lib/gallery-appearance";
import { Bodoni_Moda } from "next/font/google";
import { ArrowDownIcon } from "./FoturaIcons";

import { eventLabel, type ProjectEvent } from "../../lib/project-event";
import type { GalleryHeroStyle } from "../../lib/gallery-hero";
// Editorial typeface, scoped to public covers rather than the dashboard.
export const publicCoverFont = Bodoni_Moda({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-public-cover",
  preload: false,
});

type PublicProjectHeroProps = {
  color: string;
  imageUrl: string | null; fallbackUrl?:string|null;
  studioName: string | null;
  title: string;
  description: string | null;
  variant?: GalleryHeroStyle | null;
  event?: ProjectEvent | null;
  appearance?:Appearance; miniature?:"phone"|"desktop";
  preview?: boolean;
  scrollLabel?: string;
};

function coverTextColor(color: string) {
  const hex = color.replace("#", "");
  if (!/^[\da-f]{6}$/i.test(hex)) return "#fff";
  const r = parseInt(hex.slice(0, 2), 16),
    g = parseInt(hex.slice(2, 4), 16),
    b = parseInt(hex.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? "#111218" : "#fff";
}

export default function PublicProjectHero({
  color,
  imageUrl,fallbackUrl,
  studioName,
  title,
  description,
  event,
  variant,appearance:a,miniature,
  preview,
  scrollLabel = "Ver fotografias",
}: PublicProjectHeroProps) {
  const layout=a?.align==="left"?"premium":a?.align==="center"?"minimal":a?.align==="right"?"tech":variant;
  const label = eventLabel(event);
  return (
    <header
      className={`ft-cover ${publicCoverFont.variable}`}
      data-layout={layout} data-font={a?.font} data-mini={miniature} data-designed={Boolean(a)}
      data-preview={preview}
      style={{
        backgroundColor: color,
        backgroundImage:imageUrl?undefined:"radial-gradient(ellipse at 85% 15%,color-mix(in srgb,var(--ft-surface) 32%,transparent),transparent 62%),linear-gradient(135deg,transparent 38%,color-mix(in srgb,currentColor 8%,transparent))",
 minHeight:miniature?((a?.height||(miniature==="phone"?72:68))*(miniature==="phone"?2.1:0.61))+"cqw":a?.height&&!preview?a.height+"svh":undefined,
        color: imageUrl ? "#fff" : coverTextColor(color),
      }}
    >
      <style>{css}</style>
      {imageUrl && (
        <div
          className="ft-cover-bg"
          style={{backgroundPosition:a&&(a.x!==50||a.y!==50)?a.x+"% "+a.y+"%":undefined, backgroundImage: [imageUrl,...(fallbackUrl&&!imageUrl.startsWith("data:")&&fallbackUrl!==imageUrl?[fallbackUrl]:[])].map(url=>`url("${url}")`).join(",") }}
        />
      )}
      {imageUrl&&a?.shade?<div style={{position:"absolute",inset:0,background:"black",opacity:a.shade/100,zIndex:-1}}/>:null}
      {studioName?.trim() && <div className="ft-cover-name">{studioName}</div>}
      <div className="ft-cover-copy">
        {label && <div className="ft-cover-event">{label}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        <button
          type="button"
          tabIndex={preview ? -1 : 0}
          disabled={preview}
          onClick={(e) =>
            e.currentTarget
              .closest("header")
              ?.nextElementSibling?.scrollIntoView({
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                  .matches
                  ? "instant"
                  : "smooth",
              })
          }
        >
          <ArrowDownIcon size={16} />
          {scrollLabel}
        </button>
      </div>
    </header>
  );
}

const css = `
.ft-cover{container-type:inline-size;isolation:isolate;position:relative;text-align:left;min-height:clamp(460px,68svh,930px);box-sizing:border-box;padding:calc(30px + env(safe-area-inset-top,0px)) clamp(20px,5vw,100px) clamp(40px,7vh,94px);display:flex;flex-direction:column;gap:45px;justify-content:space-between;overflow-wrap:anywhere;--side:90deg}
.ft-cover-bg,.ft-cover-bg:after{position:absolute;inset:0;background:center 46% / cover;z-index:-1}
.ft-cover-bg:after{content:"";background:linear-gradient(var(--side),#16101173,transparent 68%),linear-gradient(#19102044,transparent 42%,#100c175c)}
.ft-cover-name{font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.26em;line-height:42px}
.ft-cover-copy{position:relative;margin-top:auto}
.ft-cover-event{font-size:13px;letter-spacing:.045em;white-space:pre-wrap}
html body .ft-cover .ft-cover-copy h1{font:400 clamp(60px,7.61cqw,140px)/1.12 var(--font-public-cover),Georgia,serif!important;letter-spacing:-.045em!important;margin:10px 0 30px;color:inherit!important;text-shadow:0 2px 26px #15101c24;text-wrap:balance}
.ft-cover-copy p{max-width:680px;margin:-10px 0 24px;line-height:1.55;font-size:15px;color:inherit}
html body .ft-cover .ft-cover-copy button{display:inline-flex;gap:9px;align-items:center;background:white!important;color:#272637!important;min-height:49px;padding:0 24px;border:0;border-radius:50px;font-size:13px;font-weight:500;cursor:pointer;opacity:1;box-shadow:0 2px 16px #100c1712}
html body .ft-cover .ft-cover-copy button:hover{background:#f0edf7!important}
.ft-cover[data-layout=minimal]{text-align:center}
.ft-cover[data-layout=minimal] .ft-cover-copy p{margin-inline:auto}
.ft-cover[data-layout=minimal] .ft-cover-bg:after{background:linear-gradient(#17121b66,transparent 32%,#100c17aa)}
.ft-cover[data-layout=tech]{text-align:right;--side:270deg}
.ft-cover[data-layout=tech] p{margin-left:auto}
@media(max-width:820px){.ft-cover{min-height:65svh}}
@media(max-width:600px){
.ft-cover{min-height:72svh;padding:calc(18px + env(safe-area-inset-top,0px)) 20px 34px}
.ft-cover-name{font-size:10px;letter-spacing:.16em}
.ft-cover-bg{background-position:62% 50%}.ft-cover-bg:after{background:linear-gradient(#20111855,transparent 34%,#1a1014c4)}
.ft-cover-event{font-size:11px}
html body .ft-cover:not([data-preview=true]):not([data-designed=true]) .ft-cover-copy h1{font-size:clamp(38px,10.8vw,60px)!important;margin-bottom:20px}
}
.ft-cover[data-preview=true]{min-height:100%;padding:30px 56px 48px}
html body .ft-cover[data-font=sora] .ft-cover-copy h1{font-family:var(--font-sora),sans-serif!important}
html body .ft-cover[data-font=classic] .ft-cover-copy h1{font-family:Georgia,serif!important}

/* Project covers use the same proportions at gallery and designer widths. */
.ft-cover[data-designed=true] {
  padding:calc(4vw + env(safe-area-inset-top,0px)) 5vw 4vw;
  gap:3vw;
}
.ft-cover[data-designed=true][data-mini]{padding:4cqw 5cqw;gap:3cqw}
.ft-cover[data-designed=true] .ft-cover-name,
.ft-cover[data-designed=true] .ft-cover-event{
  font-size:clamp(11px,1.4cqw,18px);line-height:1.3;
}
html body .ft-cover[data-designed=true] .ft-cover-copy h1{
  font-size:min(7.6cqw,144px)!important; margin:1cqw 0 3cqw!important;
}
html body .ft-cover[data-designed=true] .ft-cover-copy button{
  min-height:44px;padding:1.2cqw 2.4cqw;font-size:clamp(13px,1.3cqw,18px);gap:1cqw;
}
.ft-cover[data-designed=true] button svg{width:clamp(15px,1.6cqw,22px);height:auto}
.ft-cover[data-designed=true][data-mini] .ft-cover-name,
.ft-cover[data-designed=true][data-mini] .ft-cover-event {font-size:1.4cqw}
html body .ft-cover[data-designed=true][data-mini] .ft-cover-copy button{
  min-height:0;font-size:1.3cqw;cursor:default;
}
.ft-cover[data-designed=true][data-mini] button svg{width:1.6cqw}
.ft-cover[data-mini=desktop] .ft-cover-bg{background-position:center 46%}
.ft-cover[data-mini=desktop] .ft-cover-name{letter-spacing:.26em}
.ft-cover[data-mini=phone] .ft-cover-bg{background-position:62% 50%}
.ft-cover[data-mini=phone] .ft-cover-name{letter-spacing:.16em}
@media(max-width:600px){
  html body .ft-cover[data-designed=true]:not([data-mini]) .ft-cover-copy h1{font-size:11cqw!important}
  .ft-cover[data-designed=true]:not([data-mini]) .ft-cover-copy button{padding:3cqw 5cqw;gap:2cqw}
}
html body .ft-cover[data-designed=true][data-mini=phone] .ft-cover-copy h1{font-size:11cqw!important}
html body .ft-cover[data-designed=true][data-mini=phone] .ft-cover-copy button{padding:3cqw 5cqw;gap:2cqw;font-size:3.33cqw;min-height:11.3cqw}
.ft-cover[data-designed=true][data-mini=phone] button svg{width:3.85cqw}
.ft-cover[data-designed=true][data-mini=phone] .ft-cover-name,.ft-cover[data-designed=true][data-mini=phone] .ft-cover-event{font-size:2.82cqw}
`;
