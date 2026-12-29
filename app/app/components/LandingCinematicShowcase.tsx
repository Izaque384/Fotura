"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon, ImageIcon } from "./FoturaIcons";
import dynamic from "next/dynamic";
import type { Locale } from "../../lib/i18n";
import type { AberturaPublica } from "../../lib/cinematic-intro";

const ProjectCinematicIntro = dynamic(() => import("./ProjectCinematicIntro"), { ssr: false });

const poster = "/hero/casamento-por-do-sol.webp";
const movie = "/media/fotura-abertura-web-720p.mp4";
const imagensDemonstracao = [
  poster,
  "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1600&q=88",
  "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1600&q=88",
];

const copy = {
  pt: {
    kicker: "Abertura cinematográfica",
    title: "A experiência começa antes da", emphasis: "primeira foto.",
    description: "Receba seus clientes com uma sequência de fotos ou um vídeo. Dê o seu toque à abertura com a marca do estúdio e uma mensagem para quem viveu a história.",
    photos: "Fotografias", video: "Vídeo", format: "Formato da abertura",
    enter: "Entrar na galeria", back: "Voltar à abertura", pause: "Pausar", play: "Reproduzir",
    audio: "Som ambiente", failed: "Vídeo indisponível. Veja as fotografias ou tente novamente.", retry: "Tentar novamente",
    studio: "ATELIÊ FOTOGRAFIA",
    phrase: "Alguns momentos merecem ser revividos.",
    project: "Marina & Pedro",
    story: "Cada encontro, cada detalhe, cada lembrança. Esta é a história de vocês.",
    previewAction: "Abrir demonstração cinematográfica em tela cheia",
  },
  en: {
    kicker: "Cinematic introduction",
    title: "The experience begins before the", emphasis: "first photo.",
    description: "Welcome clients with a slideshow or a video. Make the opening yours with your studio branding and a personal message for the people in the story.",
    photos: "Photos", video: "Video", format: "Opening format",
    enter: "Enter gallery", back: "Back to intro", pause: "Pause", play: "Play",
    audio: "Ambient sound", failed: "Video unavailable. View the photos or try again.", retry: "Try again",
    studio: "ATELIER PHOTOGRAPHY",
    phrase: "Some moments deserve to be relived.",
    project: "Marina & Pedro",
    story: "Every encounter, every detail, every memory. This is your story.",
    previewAction: "Open the cinematic introduction in full screen",
  },
  es: {
    kicker: "Apertura cinematográfica",
    title: "La experiencia comienza antes de la", emphasis: "primera foto.",
    description: "Recibe a tus clientes con una secuencia de fotos o un vídeo. Personaliza la apertura con la marca de tu estudio y un mensaje para quienes vivieron la historia.",
    photos: "Fotografías", video: "Vídeo", format: "Formato de apertura",
    enter: "Entrar en la galería", back: "Volver a la apertura", pause: "Pausar", play: "Reproducir",
    audio: "Sonido ambiente", failed: "Vídeo no disponible. Mira las fotos o vuelve a intentarlo.", retry: "Reintentar",
    studio: "ATELIER FOTOGRAFÍA",
    phrase: "Hay momentos que merecen revivirse.",
    project: "Marina & Pedro",
    story: "Cada encuentro, cada detalle, cada recuerdo. Esta es vuestra historia.",
    previewAction: "Abrir la apertura cinematográfica a pantalla completa",
  },
} as const;

// The studio reel is silent. Generate a soft breeze only on explicit opt-in.
function breeze() {
  const ctx = new AudioContext();
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i=0; i<samples.length; i++) samples[i] = Math.random()*2-1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.frequency.value = 680;
  const gain = ctx.createGain();
  gain.gain.value = 0.085;
  const swell = ctx.createOscillator();
  swell.frequency.value = 0.16;
  const depth = ctx.createGain();
  depth.gain.value = 0.035;
  swell.connect(depth).connect(gain.gain);
  noise.connect(filter).connect(gain).connect(ctx.destination);
  noise.start();
  swell.start();
  return ctx;
}

export default function LandingCinematicShowcase({locale}:{locale:Locale}) {
  const texto = copy[locale];
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const sound = useRef<AudioContext | null>(null);
  const [mode,setMode] = useState<"fotos"|"video">("fotos");
  const [active,setActive] = useState(false);
  const [paused,setPaused] = useState(true);
  const [full,setFull] = useState(false);
  const [gallery,setGallery] = useState(false);
  const [index,setIndex] = useState(0);
  const [audible,setAudible] = useState(false);
  const [audioAvailable,setAudioAvailable] = useState(false);
  const [failed,setFailed] = useState(false);
  const playing = active && !paused && !gallery && !full && !failed;
  const film = mode==="video";

  useEffect(()=>{
    const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
    const preference=()=>setPaused(motion.matches);
    preference();
    motion.addEventListener("change",preference);
    setAudioAvailable(typeof AudioContext!=="undefined");
    let visible=false;
    const update=()=>setActive(visible&&!document.hidden);
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.intersectionRatio>=0.15;
      update();
    },{threshold:0.15});
    observer.observe(frame.current!);
    document.addEventListener("visibilitychange",update);
    return ()=>{
      observer.disconnect();
      document.removeEventListener("visibilitychange",update);
      motion.removeEventListener("change",preference);
      void sound.current?.close();
      sound.current=null;
    };
  },[]);

  useEffect(()=>{
    const player=video.current;
    if(!playing){player?.pause();return}
    if(!film){
      const timer=window.setInterval(()=>setIndex(i=>(i+1)%imagensDemonstracao.length),5000);
      return ()=>window.clearInterval(timer);
    }
    if(player){
      let cancelled=false;
      void player.play().catch(()=>{if(!cancelled)setPaused(true)});
      return ()=>{cancelled=true;player.pause()};
    }
  },[film,playing]);

  useEffect(()=>{
    const ctx=sound.current;
    if(!ctx)return;
    if(audible && (playing || (full && active))) void ctx.resume().catch(()=>setAudible(false));
    else void ctx.suspend();
  },[audible,playing,full,active]);

  function select(next:typeof mode){
    setMode(next);
    setIndex(0);
    setFailed(false);
    setGallery(false);
    setPaused(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  const config:AberturaPublica={
    ativo:true, estilo:"cinematografico", duracao:15, frase:texto.phrase,
    fotos:imagensDemonstracao.map((url,i)=>({url,pastaId:"demo",arquivo:"foto-"+i+".jpg"})),
    fundo:mode, video:null, videoUrl:film?movie:null, versao:"landing-demo-"+mode
  };
  return (
    <section className="lp2-section lp2-opening-section" aria-labelledby="lp2-opening-title">
      <div className="lp2-shell lp2-opening">
        <div className="lp2-kicker">{texto.kicker}</div>
        <h2 id="lp2-opening-title">{texto.title}{" "}<em>{texto.emphasis}</em></h2>
        <p>{texto.description}</p>
        <div className="lp2-format" role="group" aria-label={texto.format}>
          <button type="button" aria-pressed={!film} onClick={()=>select("fotos")}><ImageIcon size={17}/>{texto.photos}</button>
          <button type="button" aria-pressed={film} onClick={()=>select("video")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="14" height="14" rx="3"/><path d="M16 10l6-4v12l-6-4"/></svg>{texto.video}
          </button>
        </div>
        <div className="lp2-cinema" ref={frame}>
          {gallery ? <div className="lp2-samples">
            {imagensDemonstracao.map((url,i)=><img key={url} src={url} alt={texto.project+" · 0"+(i+1)} onError={e=>{if(!e.currentTarget.src.endsWith(poster))e.currentTarget.src=poster}}/>)}
            <button type="button" autoFocus onClick={()=>setGallery(false)}>← {texto.back}</button>
          </div> : <>
            <div key={mode} aria-hidden="true" className="lp2-scene" data-playing={playing}>
              {film ? <video ref={video} src={movie} muted loop playsInline poster="/media/fotura-abertura-poster.jpg" preload="metadata" onError={()=>setFailed(true)}/> :
                imagensDemonstracao.map((url,i)=><img key={url} alt="" loading="lazy" src={url} data-current={index===i} onError={e=>{if(url!==poster && !e.currentTarget.src.endsWith(poster))e.currentTarget.src=poster}}/>)}
            </div>
            <div className="lp2-film-top">
              <span>{texto.studio}</span>
              <button type="button" aria-label={texto.previewAction} title={texto.previewAction} onClick={()=>setFull(true)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/></svg>
              </button>
            </div>
            <div className="lp2-film-caption">
              {failed ? <><p role="status">{texto.failed}</p><button type="button" onClick={()=>{video.current?.load();setFailed(false);setPaused(false)}}>{texto.retry}</button></> :
                <><p>{texto.phrase}</p><strong>{texto.project}</strong>
                <button type="button" onClick={()=>setGallery(true)}>{texto.enter}<ArrowRightIcon size={16}/></button></>}
            </div>
            {!failed && <div className="lp2-film-bottom">
              <button type="button" aria-label={paused?texto.play:texto.pause} onClick={()=>setPaused(!paused)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{paused?<path d="M6 4l13 8-13 8Z"/>:<path strokeWidth="4" d="M8 5v14m8-14v14"/>}</svg>
              </button>
              {!film && <span className="lp2-film-count">0{index+1} / 03</span>}
              {audioAvailable && <button type="button" aria-label={texto.audio} aria-pressed={audible} title={texto.audio} onClick={()=>{
                try{sound.current??=breeze();setAudible(!audible);if(!audible)setPaused(false)}
                catch{setAudioAvailable(false)}
              }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l6-5v16l-6-5H3Z"/><path d={audible?"M16 9q3 3 0 6m3-9q6 6 0 12":"M17 10l5 5m0-5-5 5"}/></svg>
              </button>}
            </div>}
          </>}
        </div>
      </div>
      {full && <ProjectCinematicIntro preview projetoNome={texto.project} projetoDescricao={texto.story}
        studioNome={texto.studio} config={config} onFinish={()=>setFull(false)}/>}
    </section>
  );
}
