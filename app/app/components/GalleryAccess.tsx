"use client";

import {useState} from "react";
import {EyeIcon,ShieldIcon} from "./FoturaIcons";
import GalleryCredit from "./GalleryCredit";
import {PanelButton} from "./PanelKit";

type Props={
  project?:boolean; title:string; studio?:string|null; logo?:string|null;
  password:string; error:string; busy:boolean;
  onChange:(password:string)=>void; enter:()=>void;
};

export function GalleryAccess({project,title,studio,logo,password,error,busy,onChange,enter}:Props){
  const [visible,show]=useState(false);
  return <main className="ft-access" lang="pt-BR" data-no-i18n="">
    <form onSubmit={e=>{e.preventDefault();if(!busy)enter()}}>
      {logo?<img src={logo} alt=""/>:<ShieldIcon size={28}/>}
      {studio?.trim()&&<strong style={{color:"#514780",fontSize:17,marginBottom:12}}>{studio.trim()}</strong>}
      <small>{project?"PROJETO PROTEGIDO":"GALERIA PROTEGIDA"}</small>
      <h1>{title}</h1>
      <p>Digite a senha enviada pelo fotógrafo para ver suas fotos.</p>
      <label htmlFor="access-password">Senha</label>
      <div className="ft-password">
        <input id="access-password" placeholder="Senha" type={visible?"text":"password"} value={password}
          autoComplete="current-password" autoFocus onChange={e=>onChange(e.target.value)}
          aria-invalid={!!error} aria-describedby={error?"access-error":undefined}/>
        <button type="button" aria-label={visible?"Ocultar senha":"Mostrar senha"} aria-pressed={visible} onClick={()=>show(!visible)}><EyeIcon/></button>
      </div>
      {error&&<p role="alert" id="access-error"><b aria-hidden="true">!</b>{error}</p>}
      <PanelButton className="ft-button-primary" type="submit" primary disabled={busy}>{busy?"Verificando…":"Entrar"}</PanelButton>
      <GalleryCredit/>
    </form>
  </main>;
}
