"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { OpticalIris } from "@/components/optical-iris";

export default function HomePage() {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    const audio = new Audio("/media/audio-oeil.mp3");
    let active = true;
    const finish = () => {
      if (!active) return;
      active = false;
      audio.pause();
      window.location.replace("/login");
    };
    let timer = window.setTimeout(finish, 5000);
    audio.onplaying = () => {
      if (!active) return;
      setSpeaking(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(finish, Number.isFinite(audio.duration) ? audio.duration * 1000 + 2000 : 30000);
    };
    audio.onended = finish;
    // Si la lecture automatique est bloquée, conserver les cinq secondes d’introduction.
    void audio.play().catch(() => {});
    return () => {
      active = false;
      window.clearTimeout(timer);
      audio.pause();
      audio.onended = audio.onplaying = null;
    };
  }, []);

  return (
    <main style={{minHeight:"100svh", display:"flex", flexDirection:"column", alignItems:"center",
      justifyContent:"center", padding:"44px 16px", textAlign:"center", gap:20,
      background:"radial-gradient(ellipse at 50% 40%,#103762,#030916 68%)",color:"#eef8ff",fontFamily:"system-ui,sans-serif"}}>
      <div style={{width:"min(68vw,42svh,430px)",marginBottom:16}}><OpticalIris /></div>
      <h1 style={{fontSize:"clamp(34px,6vw,70px)",fontWeight:700,letterSpacing:".09em",lineHeight:1}}>TV<span style={{color:"#65e3ff"}}>+</span>A OS</h1>
      <p style={{color:"#b9d2eb"}}>Système éditorial de TV+ Afrique</p>
      <Link className="robot-btn" href="/login">Accéder à la connexion</Link>
      <p style={{fontSize:13,color:"#9bbbd9"}}>{speaking ? "Connexion à la fin de l’introduction" : "Redirection automatique dans quelques instants"}</p>
    </main>
  );
}
