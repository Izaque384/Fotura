import { Bodoni_Moda } from "next/font/google";
import { ChevronDownIcon } from "./FoturaIcons";

// Editorial typeface, scoped to public covers rather than the dashboard.
export const publicCoverFont = Bodoni_Moda({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-public-cover",
  preload: false,
});

type PublicProjectHeroProps={
  color:string;
  imageUrl:string|null;
  studioName:string|null;
  title:string;
  description:string|null;
  scrollLabel?:string;
};

export function PublicCoverScrollHint({label,color="#fff",onImage=false}:{label:string;color?:string;onImage?:boolean}){
  return <div className={"public-cover-scroll-hint"+(onImage?" on-image":"")} style={{color}}>
    <span>{label}</span>
    <ChevronDownIcon size={20}/>
  </div>;
}

function coverTextColor(color:string){
  const hex=color.replace("#","");
  if(!/^[\da-f]{6}$/i.test(hex))return "#fff";
  const r=parseInt(hex.slice(0,2),16),g=parseInt(hex.slice(2,4),16),b=parseInt(hex.slice(4,6),16);
  return (.299*r+.587*g+.114*b)/255>.6?"#111218":"#fff";
}

export default function PublicProjectHero({color,imageUrl,studioName,title,description,scrollLabel="Role para baixo para ver as fotos"}:PublicProjectHeroProps){
  const textColor=imageUrl?"#fff":coverTextColor(color);
  return <header className={`pph-hero ${publicCoverFont.variable}`} style={{backgroundColor:color}}>
    <style>{css}</style>
    {imageUrl&&<div className="pph-bg" style={{backgroundImage:`url("${imageUrl}")`}}/>}
    <div className="pph-wrap" style={{color:textColor}}>
      {studioName?.trim() && <div className="pph-studio">{studioName}</div>}
      <div className="pph-info" style={{color:textColor}}>
        <h1>{title}</h1>
        {description&&<p>{description}</p>}
      </div>
    </div>
    <PublicCoverScrollHint label={scrollLabel} color={textColor} onImage={Boolean(imageUrl)}/>
  </header>;
}

const css=`
.pph-hero{position:relative;overflow:hidden;background:#F0EDF7}
.pph-bg{position:absolute;inset:0;background-size:cover;background-position:center center;background-repeat:no-repeat;transform:none}
.pph-bg:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,7,16,.37),rgba(7,7,16,.23) 30%,rgba(7,7,16,.32) 58%,rgba(7,7,16,.26))}
.pph-wrap{position:relative;min-height:100vh;min-height:100svh;box-sizing:border-box;margin:auto;padding:calc(96px + env(safe-area-inset-top,0px)) clamp(32px,6vw,96px) calc(96px + env(safe-area-inset-bottom,0px));display:flex;align-items:center;justify-content:center;text-align:center}
.pph-info{width:min(1120px,100%);color:#fff}
.pph-info h1{max-width:1180px;margin:0 auto;font-size:clamp(48px,6.4vw,104px);line-height:1.08;font-weight:400;letter-spacing:-.035em;text-wrap:balance;overflow-wrap:anywhere}
.pph-info h1:not(:last-child){margin-bottom:22px}
.pph-info p{max-width:900px;margin:0 auto;font-size:clamp(14px,.95vw,17px);line-height:1.55;opacity:.88}
@media(max-width:720px){
  .pph-wrap{padding:calc(80px + env(safe-area-inset-top,0px)) 20px calc(80px + env(safe-area-inset-bottom,0px));text-align:center}
  .pph-info h1{font-size:clamp(32px,10vw,64px);line-height:1.12}
  .pph-info h1:not(:last-child){margin-bottom:16px}
  .pph-info p{max-width:560px;margin-inline:auto;font-size:clamp(13px,3.2vw,16px);line-height:1.55}
}
`;
