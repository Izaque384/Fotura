"use client";
import MenuFotografo from "../MenuFotografo";
import {PanelLoading} from "../components/PanelKit";

export default function Loading() {
  return <div className="mf-shift"><MenuFotografo/><main style={{paddingTop:80}}>
    <PanelLoading label="Carregando envio de fotos" shape="upload"/>
  </main></div>;
}
