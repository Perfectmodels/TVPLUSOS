"use client";

import { useEffect, useRef, useState } from "react";
import { OpticalIris } from "@/components/optical-iris";

type Playback = "loading" | "playing" | "blocked" | "paused" | "error" | "complete";
const messages: Record<Playback,string> = {
  loading:"L’introduction sonore démarre.",
  playing:"Bienvenue dans TV+A OS. La connexion s’ouvrira à la fin de l’introduction.",
  blocked:"Touchez l’écran pour démarrer l’introduction sonore.",
  paused:"L’introduction est en pause. Reprenez-la pour accéder à la connexion.",
  error:"La voix n’a pas pu être chargée. Vérifiez votre connexion puis relancez l’introduction.",
  complete:"Introduction terminée. Ouverture de votre espace de connexion…",
};

export default function HomePage() {
  const audio = useRef<HTMLAudioElement>(null);
  const play = useRef<() => void>(() => {});
  const [state,setState]=useState<Playback>("loading");

  useEffect(()=>{
    const a=audio.current;
    if(!a)return;
    let live=true, completed=false, resume=document.hidden, attempt=0;
    let timeout=0, closing=0;
    let current:Playback="loading";
    const update=(s:Playback)=>{current=s;if(live)setState(s);};
    const clear=()=>window.clearTimeout(timeout);
    const fail=()=>{if(!live||completed)return;attempt++;clear();a.pause();update("error");};
    const playing=()=>{if(!live||completed)return;if(document.hidden){resume=true;a.pause();return;}clear();update("playing");};
    const start=async()=>{
      if(!live||completed)return;
      if(document.hidden){resume=true;return;}
      if(!a.paused){playing();return;}
      if(current==="error"){a.load();try{a.currentTime=0;}catch{/* metadata may not be ready */}}
      const ticket=++attempt;
      a.muted=false;a.volume=1;update("loading");clear();
      timeout=window.setTimeout(()=>{if(ticket===attempt&&current==="loading")fail();},10000);
      try{await a.play();if(live&&ticket===attempt&&!completed)playing();}
      catch(e){if(!live||ticket!==attempt||completed)return;clear();
        if(e instanceof DOMException&&e.name==="NotAllowedError")update("blocked");else fail();}
    };
    play.current=()=>{void start();};
    const pause=()=>{if(live&&!completed&&!a.ended&&current==="playing")update("paused");};
    const ended=()=>{if(!live||completed||!a.ended)return;completed=true;clear();update("complete");
      closing=window.setTimeout(()=>window.location.assign("/login"),window.matchMedia("(prefers-reduced-motion: reduce)").matches?0:350);};
    const visibility=()=>{if(completed)return;if(document.hidden&&!a.paused){resume=true;a.pause();}
      else if(!document.hidden&&resume){resume=false;void start();}};
    const hide=()=>{attempt++;clear();a.pause();};
    const show=(e:PageTransitionEvent)=>{if(!e.persisted)return;completed=false;try{a.currentTime=0;}catch{/* metadata may not be ready */}void start();};
    a.addEventListener("playing",playing);a.addEventListener("pause",pause);a.addEventListener("ended",ended);a.addEventListener("error",fail);
    document.addEventListener("visibilitychange",visibility);window.addEventListener("pagehide",hide);window.addEventListener("pageshow",show);
    document.documentElement.classList.add("tvos-intro-active");
    void start();
    return()=>{live=false;attempt++;clear();window.clearTimeout(closing);play.current=()=>{};
      a.removeEventListener("playing",playing);a.removeEventListener("pause",pause);a.removeEventListener("ended",ended);a.removeEventListener("error",fail);
      document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pagehide",hide);window.removeEventListener("pageshow",show);
      a.pause();document.documentElement.classList.remove("tvos-intro-active");};
  },[]);

  const actionable=state==="blocked"||state==="paused"||state==="error";
  return <div id="tvos-welcome-intro" className={`tvos-intro${state==="complete"?" is-closing":""}`} role="region" aria-labelledby="tvos-intro-title" aria-describedby="tvos-intro-description" data-state={state} data-intro-active>
    <div className="tvos-intro__aurora" aria-hidden="true"/>
    <div className="tvos-intro__header"><span className="tvos-intro__brand" style={{fontWeight:750,fontFamily:"Barlow, sans-serif"}}>TV<span style={{color:"#65e3ff"}}>+</span>A OS</span></div>
    <div className="tvos-intro__scene">
      <div className="tvos-intro__eye"><OpticalIris speaking={state==="playing"}/></div>
      <div className="tvos-intro__content">
        <h1 id="tvos-intro-title">Bienvenue dans<br/><span className="tvos-intro__luminous">TV+A OS.</span></h1>
        <p id="tvos-intro-description">L’espace partagé de TV+ Afrique,<br/>de la rédaction à l’antenne.</p>
        <div className="tvos-intro__actions">
          {actionable&&<button type="button" className="tvos-intro__button tvos-intro__button--primary" onClick={()=>play.current()}><span className="material-symbols-outlined" aria-hidden="true">{state==="blocked"?"volume_up":"play_arrow"}</span>{state==="blocked"?"Activer le son":state==="paused"?"Reprendre l’introduction":"Relancer l’introduction"}</button>}
          <noscript><a className="tvos-intro__button tvos-intro__button--primary" href="/login">Ouvrir la connexion</a></noscript>
        </div>
        <p id="tvos-intro-status" className="tvos-intro__status" role="status" aria-live="polite">{messages[state]}</p>
      </div>
    </div>
    <p className="tvos-intro__signature">Informer. Coordonner. Inspirer.</p>
    <audio ref={audio} preload="auto" src="/media/audio-oeil.mp3"/>
  </div>;
}
