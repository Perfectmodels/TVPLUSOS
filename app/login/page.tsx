"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { isRoleKey, normalizeRoleMetiers } from "@/lib/types";

const guides = [
  { key: "redaction", title: "Rédaction", icon: "edit_document", heading: "Faire émerger les bons sujets", text: "Retrouvez les sujets, les affectations et les conférences de rédaction dans un espace commun." },
  { key: "production", title: "Production", icon: "movie_edit", heading: "Passer du terrain à la livraison", text: "Suivez le terrain, le montage, l’habillage et la livraison dans les conducteurs de production." },
  { key: "antenne", title: "Antenne", icon: "live_tv", heading: "Préparer le passage à l’antenne", text: "Consultez les conducteurs validés, les scripts et les horaires de passage." },
  { key: "equipe", title: "Équipe", icon: "groups", heading: "Garder le même fil avec l’équipe", text: "Attribuez des tâches, partagez des fichiers et échangez les consignes dans les dossiers métier." },
  { key: "digital", title: "Digital", icon: "public", heading: "Prolonger les sujets en ligne", text: "Préparez les contenus numériques, demandez leur validation et suivez leur planification." },
];

const ROBOT_LOGIN_CSS = `
  :root {
    --robot-bg: #050508;
    --robot-panel: #0a0a12;
    --robot-border: #1a1a2e;
    --robot-cyan: #00f3ff;
    --robot-magenta: #ff00ff;
    --robot-blue: #0088ff;
    --robot-green: #00ff88;
    --robot-text: #e6f4ff;
    --robot-text-dim: #8899aa;
    --robot-glow: 0 0 20px rgba(0, 243, 255, 0.35);
    --robot-glow-magenta: 0 0 20px rgba(255, 0, 255, 0.35);
  }

  .robot-login-wrap {
    position: relative; z-index: 20; max-width: 1180px; margin: 0 auto; padding: 2rem 1rem 4rem;
    display: grid; grid-template-columns: 1fr minmax(320px, 460px); gap: clamp(36px, 7vw, 100px);
    align-items: center; min-height: 100svh;
  }
  @media (max-width: 1000px) {
    .robot-login-wrap { grid-template-columns: 1fr; gap: 32px; padding: 16px 24px 32px; }
    .robot-login__signin { width: 100%; max-width: 420px; padding: 26px; margin: 0 auto; }
    .robot-login__guide { max-width: 480px; margin: 0 auto; }
  }
  @media (max-width: 700px) {
    .robot-login__header { padding: 16px 20px; }
    .robot-login__brand { font-size: 18px; }
    .robot-login__layout { display: flex; flex-direction: column; gap: 42px; padding: 12px 20px 28px; }
    .robot-login__signin { padding: 24px; }
    .robot-login__eye { width: 180px; }
    .robot-login__guide h2 { font-size: 30px; }
    .robot-login__topics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .robot-login__topics button { font-size: 12px; }
    .robot-login__scope { font-size: 12px; }
  }

  .robot-login__header {
    display: flex; justify-content: space-between; align-items: center; gap: 16px;
    padding: 24px clamp(20px, 5vw, 72px); z-index: 30;
  }
  .robot-login__brand { font-family: "Rajdhani", sans-serif; font-size: 22px; font-weight: 700; letter-spacing: 0.2em; color: #f0f6ff; text-transform: uppercase; }
  .robot-login__replay {
    display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-size: 13px; color: #bcd4ed;
    text-decoration: underline; text-underline-offset: 4px; transition: all 0.2s ease;
  }
  .robot-login__replay:hover { color: #fff; }

  .robot-login__signin {
    background: rgba(10, 10, 18, 0.75);
    border: 1px solid var(--robot-border);
    border-left: 3px solid var(--robot-cyan);
    border-radius: 10px;
    padding: 40px 32px;
    backdrop-filter: blur(16px) saturate(150%);
    box-shadow:
      0 0 40px rgba(0, 243, 255, 0.1),
      inset 0 0 30px rgba(0, 243, 255, 0.04);
    position: relative; overflow: hidden;
  }
  .robot-login__signin::before {
    content: ""; position: absolute; top: 0; left: 0; right: 0; height: 1px;
    background: linear-gradient(to right, transparent, var(--robot-cyan), transparent);
    opacity: 0.6;
  }
  .robot-login__signin h1 {
    font-family: "Rajdhani", sans-serif; font-size: 30px; font-weight: 700; letter-spacing: 0.15em;
    line-height: 1.2; margin: 0 0 8px; color: var(--robot-text); text-transform: uppercase;
  }
  .robot-login__lead {
    color: var(--robot-text-dim); font-size: 14px; line-height: 1.6; margin-bottom: 28px;
  }

  .robot-label {
    display: block; font-family: "Rajdhani", sans-serif; font-size: 0.75rem; font-weight: 600;
    letter-spacing: 0.15em; text-transform: uppercase; color: var(--robot-cyan);
    margin-bottom: 6px; text-shadow: 0 0 6px rgba(0, 243, 255, 0.3);
  }
  .robot-field {
    position: relative; width: 100%; min-height: 48px; border: 1px solid var(--robot-border);
    border-radius: 6px; background: #06101f; transition: all 0.2s ease;
  }
  .robot-field:hover { border-color: #3b526e; }
  .robot-field:focus-within {
    border-color: var(--robot-cyan);
    box-shadow: 0 0 16px rgba(0, 243, 255, 0.15), inset 0 0 12px rgba(0, 243, 255, 0.08);
    outline: 2px solid var(--robot-cyan); outline-offset: 2px;
  }
  .robot-field-icon {
    display: flex; align-items: center; flex: none; padding-left: 12px; color: #a1bedf;
  }
  .robot-field input {
    width: 100%; min-width: 0; min-height: 46px; padding: 10px 12px; border: 0; border-radius: 6px;
    background: transparent; color: #f0f6ff; font-size: 16px; font-family: "Share Tech Mono", monospace;
    outline: 0; box-shadow: none;
  }
  .robot-field input::placeholder { color: #829bb9; opacity: 1; }
  .robot-field-btn {
    position: absolute; right: 6px; top: 50%; transform: translateY(-50%);
    display: flex; align-items: center; justify-content: center; min-width: 44px; min-height: 36px;
    color: #b9cce5; border-radius: 4px; background: transparent; border: none; cursor: pointer;
    transition: all 0.2s ease;
  }
  .robot-field-btn:hover { color: #fff; background: rgba(255, 255, 255, 0.05); }

  .robot-check {
    width: 17px; height: 17px; border: 1px solid #6d91b9; border-radius: 4px; background: #06101f;
    color: #6ab8e0; accent-color: #6ab8e0; cursor: pointer;
  }
  .robot-check:focus { outline: 2px solid var(--robot-cyan); outline-offset: 2px; }

  .robot-form-options {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
    margin-bottom: 24px;
  }
  .robot-remember {
    display: flex; align-items: center; gap: 8px; cursor: pointer;
    user-select: none;
  }
  .robot-remember span { font-size: 12px; color: #e9f3ff; font-family: "Rajdhani", sans-serif; }
  .robot-link {
    color: #a9e7ff; text-decoration: underline; text-underline-offset: 4px; font-size: 12px;
    font-family: "Share Tech Mono", monospace; transition: all 0.2s ease;
  }
  .robot-link:hover { color: #fff; }

  .robot-btn {
    position: relative; display: inline-flex; align-items: center; justify-content: center;
    gap: 10px; width: 100%; min-height: 48px; border-radius: 6px;
    background: transparent; border: 1px solid var(--robot-cyan); color: var(--robot-cyan);
    font-family: "Rajdhani", sans-serif; font-weight: 700; font-size: 14px; letter-spacing: 0.15em;
    text-transform: uppercase; cursor: pointer; overflow: hidden; transition: all 0.3s ease;
    box-shadow: var(--robot-glow);
  }
  .robot-btn::before {
    content: ""; position: absolute; inset: 0; background: var(--robot-cyan);
    transform: scaleX(0); transform-origin: left; transition: transform 0.3s ease; z-index: -1;
  }
  .robot-btn:hover:not(:disabled) {
    color: #050508; box-shadow: 0 0 40px rgba(0, 243, 255, 0.8); letter-spacing: 0.25em;
  }
  .robot-btn:hover:not(:disabled)::before { transform: scaleX(1); }
  .robot-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .robot-btn:active:not(:disabled) { transform: scale(0.98); }

  .robot-help {
    color: #b9cce5; font-size: 12px; line-height: 1.8; text-align: center; margin-top: 20px;
  }

  .robot-alert {
    display: flex; align-items: flex-start; gap: 10px; padding: 12px; border-radius: 7px;
    font-size: 13px; overflow-wrap: anywhere; margin-bottom: 16px;
    animation: robot-alert-in 0.4s ease-out;
  }
  @keyframes robot-alert-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
  .robot-alert-error { background: #42212b; color: #ffd3da; border: 1px solid #915064; }
  .robot-alert-success { background: #17382f; color: #b5f1d7; border: 1px solid #4b8872; }

  .robot-first {
    margin-top: 24px; border-top: 1px solid #263c55; padding-top: 16px; color: #b9cce5;
    font-size: 12px; line-height: 1.8;
  }
  .robot-first summary { cursor: pointer; min-height: 32px; color: #e9f3ff; font-weight: 600; list-style: none; }
  .robot-first ol { margin: 10px 0 0; padding-left: 20px; list-style: decimal; }
  .robot-first li + li { margin-top: 8px; }

  .robot-login__guide { grid-column: 1; grid-row: 1; text-align: center; z-index: 30; }
  .robot-login__eye {
    width: min(26vw, 260px); margin: 0 auto 24px; position: relative;
    animation: robot-float 6s ease-in-out infinite;
  }
  @keyframes robot-float { 0%, 100% { transform: translate3d(0, 0, 0); } 50% { transform: translate3d(0, -10px, 0); } }
  .robot-login__guide h2 {
    font-family: "Rajdhani", sans-serif; font-size: clamp(28px, 3vw, 40px); line-height: 1.18;
    letter-spacing: 0.12em; font-weight: 700; margin: 0 0 14px; color: var(--robot-cyan);
    text-transform: uppercase; text-shadow: var(--robot-glow);
  }
  .robot-login__guide-intro {
    margin: 0 auto 26px; font-size: 14px; color: var(--robot-text-dim); line-height: 1.8;
    max-width: 48ch; font-family: "Share Tech Mono", monospace;
  }

  .robot-login__topics {
    display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px;
    margin-bottom: 20px;
  }
  .robot-login__topics button {
    min-height: 72px; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: 8px; padding: 10px 4px; border: 1px solid #24364f;
    border-radius: 6px; color: #b9cce5; background: #091324; font-size: 11px; font-weight: 600;
    cursor: pointer; transition: all 0.25s ease; font-family: "Rajdhani", sans-serif;
  }
  .robot-login__topics button:hover {
    color: #fff; border-color: #658aae; background: #10233c; transform: translateY(-3px);
  }
  .robot-login__topics button[aria-selected=true] {
    color: #b8ecff; border-color: #81c8eb; background: #112c43;
    box-shadow: 0 0 16px rgba(0, 243, 255, 0.15);
  }

  .robot-login__panel {
    padding: 20px 4px 8px; min-height: 116px; animation: robot-panel-in 0.35s ease-out;
    text-align: left;
  }
  @keyframes robot-panel-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  .robot-login__panel h3 {
    font-weight: 650; font-size: 15px; margin-bottom: 8px; color: var(--robot-text);
    font-family: "Rajdhani", sans-serif; text-transform: uppercase; letter-spacing: 0.08em;
  }
  .robot-login__panel p {
    font-size: 13px; line-height: 1.8; color: #b9cce5; max-width: 54ch; margin: 0 auto 0;
    font-family: "Share Tech Mono", monospace;
  }

  .robot-login__scope {
    margin-top: 10px; font-size: 11px; line-height: 1.7; color: #93abc8;
    font-family: "Share Tech Mono", monospace; text-transform: uppercase; letter-spacing: 0.1em;
  }

  .robot-login__footer {
    padding: 18px 22px 26px; text-align: center; color: #a2bad8; font-size: 12px;
    font-family: "Share Tech Mono", monospace; z-index: 30;
  }

  .robot-login :focus-visible { outline: 2px solid var(--robot-cyan); outline-offset: 3px; }

  /* Oeil TV+A OS */
  .tvos-regard { position: relative; display: block; width: 100%; aspect-ratio: 1; min-width: 0; min-height: 0; overflow: hidden; border-radius: 50%; background: #020510; color-scheme: dark; isolation: isolate; }
  .tvos-regard-stage { position: absolute; inset: 0; display: grid; place-items: center; }
  .tvos-regard-eye { position: relative; width: 100%; aspect-ratio: 1; --ix: 0; --iy: 0; animation: tvos-regard-breathe 7s ease-in-out infinite; }
  .tvos-regard-layer { position: absolute; inset: 0; background: url('/images/regard-eye-741555bffeba.jpg') center / 100% 100% no-repeat; }
  .tvos-regard-iris { transform-origin: 49.8% 45.8%; -webkit-mask-image: radial-gradient(circle at 49.8% 45.8%, #000 31%, transparent 37%); mask-image: radial-gradient(circle at 49.8% 45.8%, #000 31%, transparent 37%); animation: tvos-regard-spin 60s linear infinite; }
  .tvos-regard-iris-wrap { position: absolute; inset: 0; transform: translate(calc(var(--ix) * 1.6%), calc(var(--iy) * 1.6%)); transition: transform 0.25s ease-out; }
  .tvos-regard-pupil { position: absolute; left: 49.8%; top: 45.8%; width: 23.6%; aspect-ratio: 1; margin: -11.8% 0 0 -11.8%; border-radius: 50%; background: radial-gradient(circle, #000 72%, transparent 100%); animation: tvos-regard-dilate 5.5s ease-in-out infinite; }
  .tvos-regard-glow { position: absolute; inset: 0; mix-blend-mode: screen; pointer-events: none; background: radial-gradient(circle at 49.8% 45.8%, transparent 20%, rgb(60 170 255 / 0.28) 38%, transparent 48%); animation: tvos-regard-pulse 5.5s ease-in-out infinite; }
  .tvos-regard-hud { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; mix-blend-mode: screen; }
  .tvos-regard-hud g { transform-origin: 600px 600px; }
  .tvos-regard-ring-one { animation: tvos-regard-spin 40s linear infinite; }
  .tvos-regard-ring-two { animation: tvos-regard-spin 28s linear infinite reverse; }
  .tvos-regard-ring-three { animation: tvos-regard-spin 90s linear infinite; }
  .tvos-regard-scan { position: absolute; inset: 0; pointer-events: none; mix-blend-mode: screen; background: linear-gradient(180deg, transparent, rgb(90 190 255 / 0.22), transparent) 0 -20% / 100% 14% no-repeat; -webkit-mask-image: radial-gradient(circle, #000 38%, transparent 40%); mask-image: radial-gradient(circle, #000 38%, transparent 40%); animation: tvos-regard-scan 6s ease-in-out infinite; }
  .tvos-regard-canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .tvos-regard[data-regard-paused] * { animation-play-state: paused !important; }
  @keyframes tvos-regard-spin { to { transform: rotate(360deg); } }
  @keyframes tvos-regard-dilate { 0%, 100% { transform: scale(1); } 45%, 60% { transform: scale(1.14); } }
  @keyframes tvos-regard-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
  @keyframes tvos-regard-breathe { 0%, 100% { filter: brightness(0.95) saturate(1); } 50% { filter: brightness(1.12) saturate(1.2); } }
  @keyframes tvos-regard-scan { 0% { background-position: 0 -20%; opacity: 0; } 15%, 85% { opacity: 1; } 100% { background-position: 0 120%; opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .tvos-regard * { animation: none !important; } }

  .robot-corners {
    position: absolute; top: -1px; left: -1px; right: -1px; bottom: -1px; pointer-events: none;
  }
  .robot-corner {
    position: absolute; width: 16px; height: 16px; border: 1px solid var(--robot-cyan);
    opacity: 0.5;
  }
  .robot-corner.tl { top: 0; left: 0; border-right: none; border-bottom: none; }
  .robot-corner.tr { top: 0; right: 0; border-left: none; border-bottom: none; }
  .robot-corner.bl { bottom: 0; left: 0; border-right: none; border-top: none; }
  .robot-corner.br { bottom: 0; right: 0; border-left: none; border-top: none; }
`;

const REGARD_BOOT_JS = `
  (function(){
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const eyes = new Map();
    let frameId = 0;
    let previousFrame = 0;
    let lastPointer = 0;
    const introVisible = () => !!document.querySelector('#tvos-welcome-intro[data-intro-active]');
    function schedule(){
      if (!frameId && !document.hidden && !reducedMotion.matches && [...eyes.values()].some(state => state.visible)) frameId = requestAnimationFrame(frame);
    }
    function frame(now){
      frameId = 0;
      if (document.hidden || reducedMotion.matches) return;
      const delta = Math.min((now - previousFrame) / 16.67, 3) || 1;
      previousFrame = now;
      const welcomeActive = introVisible();
      let anyActive = false;
      for (const [root, state] of eyes){
        if (!root.isConnected){ eyes.delete(root); continue; }
        const active = state.visible && state.width > 0 && (!welcomeActive || !!root.closest('#tvos-welcome-intro'));
        root.toggleAttribute('data-regard-paused', !active);
        if (!active) continue;
        anyActive = true;
        if (now - lastPointer > 2500 && now - state.lastWander > 1800){
          state.lastWander = now;
          const angle = Math.random() * Math.PI * 2;
          const distance = Math.random() * 0.8;
          state.eye.style.setProperty('--ix', (Math.cos(angle) * distance).toFixed(3));
          state.eye.style.setProperty('--iy', (Math.sin(angle) * distance).toFixed(3));
        }
        const { context, width, height } = state;
        if (!context || now - state.lastPaint < 30) continue;
        state.lastPaint = now;
        context.clearRect(0, 0, width, height);
        context.globalCompositeOperation = 'lighter';
        for (const particle of state.particles){
          particle.angle += particle.speed * delta * 2;
          const x = width / 2 + Math.cos(particle.angle) * particle.radius * width;
          const y = height / 2 + Math.sin(particle.angle) * particle.radius * height * 0.98;
          const alpha = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.002 + particle.phase));
          context.fillStyle = 'rgba(120,210,255,' + alpha.toFixed(2) + ')';
          context.beginPath(); context.arc(x, y, particle.size * width / 900, 0, Math.PI * 2); context.fill();
        }
      }
      if (anyActive) schedule();
    }
    const intersection = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      for (const entry of entries){ const state = eyes.get(entry.target); if (state) state.visible = entry.isIntersecting; }
      schedule();
    }) : null;
    function boot(){
      for (const root of document.querySelectorAll('[data-regard]')) {
        if (eyes.has(root)) continue;
        const eye = root.querySelector('[data-regard-eye]');
        const canvas = root.querySelector('canvas');
        if (!eye || !canvas) continue;
        let context = null;
        try { context = canvas.getContext('2d'); } catch {}
        const state = { eye, context, width: 0, height: 0, visible: !intersection, lastWander: 0, lastPaint: 0, particles: Array.from({ length: 24 }, () => ({ angle: Math.random() * Math.PI * 2, radius: 0.4 + Math.random() * 0.2, speed: (Math.random() * 0.0035 + 0.0008) * (Math.random() < 0.5 ? -1 : 1), size: Math.random() * 1.6 + 0.4, phase: Math.random() * Math.PI * 2 })) };
        eyes.set(root, state);
        const size = () => {
          const rect = canvas.getBoundingClientRect();
          const ratio = Math.min(devicePixelRatio || 1, 1.5);
          state.width = canvas.width = Math.min(960, Math.round(rect.width * ratio));
          state.height = canvas.height = Math.min(960, Math.round(rect.height * ratio));
          schedule();
        };
        if ('ResizeObserver' in window) new ResizeObserver(size).observe(root); else addEventListener('resize', size, { passive: true });
        size(); intersection?.observe(root);
      }
      schedule();
    }
    addEventListener('pointermove', event => {
      if (reducedMotion.matches) return;
      lastPointer = performance.now();
      for (const [root, state] of eyes){
        if (!state.visible || (introVisible() && !root.closest('#tvos-welcome-intro'))) continue;
        const rect = state.eye.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const dx = (event.clientX - rect.left - rect.width / 2) / (rect.width / 2);
        const dy = (event.clientY - rect.top - rect.height / 2) / (rect.height / 2);
        const length = Math.hypot(dx, dy) || 1;
        const clamp = Math.min(length, 1) / length;
        state.eye.style.setProperty('--ix', (dx * clamp).toFixed(3));
        state.eye.style.setProperty('--iy', (dy * clamp).toFixed(3));
      }
    }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; } else schedule(); });
    reducedMotion.addEventListener('change', () => { for (const [root] of eyes) root.toggleAttribute('data-regard-paused', reducedMotion.matches); if (reducedMotion.matches) { cancelAnimationFrame(frameId); frameId = 0; } else schedule(); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
  })();
`;

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [activePanel, setActivePanel] = useState(guides[0].key);

  useEffect(() => {
    const el = document.createElement('script');
    el.textContent = REGARD_BOOT_JS;
    document.head.appendChild(el);
    return () => { if (el.parentNode) el.parentNode.removeChild(el); };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setPending(true);
    setError(null);
    try {
      const { data, error: supabaseError } = await supabase.auth.signInWithPassword({ email, password });
      if (supabaseError) {
        setError(
          supabaseError.message === "Email not confirmed"
            ? "Confirmez votre adresse e-mail avant de vous connecter."
            : supabaseError.message === "Invalid login credentials"
              ? "E-mail ou mot de passe incorrect."
              : supabaseError.message,
        );
        return;
      }
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, role_metier, role_metiers")
        .eq("id", data.user.id)
        .single();
      if (profileError) {
        await supabase.auth.signOut();
        setError(`Connexion impossible : profil utilisateur indisponible (${profileError.message}).`);
        return;
      }
      const roleMetiers = normalizeRoleMetiers(profile.role_metiers, profile.role_metier);
      const landingRole = roleMetiers[0];
      router.replace(
        profile.role === "admin" ||
          roleMetiers.some((role) => ["directeur_information", "president_directeur_general", "redacteur_en_chef", "chef_edition"].includes(role))
          ? "/dashboard"
          : roleMetiers.includes("presentateur") || roleMetiers.includes("realisateur")
            ? "/production/presentateur"
            : isRoleKey(landingRole)
              ? `/roles/${landingRole}`
              : "/equipes",
      );
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? `Connexion impossible : ${loginError.message}`
          : "Une erreur inattendue a empêché la connexion.",
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="robot-login-wrap relative isolate min-h-[100svh] flex flex-col bg-[#020510] text-[#e6f4ff] font-[Rajdhani] antialiased overflow-x-hidden">
      <style>{ROBOT_LOGIN_CSS}</style>
      <script dangerouslySetInnerHTML={{ __html: REGARD_BOOT_JS }} />

      <header className="robot-login__header">
        <span className="robot-login__brand">
          TV<span style={{ color: "#00f3ff" }}>+</span>A OS
        </span>
        <Link href="/" className="robot-login__replay">
          <span className="material-symbols-outlined" aria-hidden="true">play_circle</span>
          Revoir l’introduction
        </Link>
      </header>

      <main className="robot-login__layout">
        <section className="robot-login__signin robot-corners" aria-labelledby="login-title">
          <span className="robot-corner tl" aria-hidden="true" />
          <span className="robot-corner tr" aria-hidden="true" />
          <span className="robot-corner bl" aria-hidden="true" />
          <span className="robot-corner br" aria-hidden="true" />

          <h1 id="login-title">Accès Système</h1>
          <p className="robot-lead">Authentification requise — TV+ A OS</p>

          {error && (
            <div className="robot-alert robot-alert-error mb-4" role="alert">
              <span className="material-symbols-outlined text-[18px] leading-none">error</span>
              <div>{error}</div>
            </div>
          )}

          <form onSubmit={submit} noValidate>
            <div className="mb-3">
              <label htmlFor="email" className="robot-label">Identifiant</label>
              <div className="robot-field">
                <span className="robot-field-icon">
                  <span className="material-symbols-outlined text-[19px]">person</span>
                </span>
                <input
                  id="email" name="email" type="email" value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email" required autoFocus
                  placeholder="agent@tvplusafrique.com"
                  aria-invalid={error ? "true" : "false"}
                />
              </div>
            </div>

            <div className="mb-4">
              <label htmlFor="password" className="robot-label">Clé d’accès</label>
              <div className="robot-field">
                <span className="robot-field-icon">
                  <span className="material-symbols-outlined text-[19px]">vpn_key</span>
                </span>
                <input
                  id="password" name="password" type={showPassword ? "text" : "password"} required
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="robot-field-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Masquer la clé" : "Afficher la clé"}
                >
                  <span className="material-symbols-outlined text-[19px]">
                    {showPassword ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>
            </div>

            <div className="robot-form-options">
              <label className="robot-remember">
                <input id="remember" name="remember" type="checkbox" className="robot-check" />
                <span>Mémoriser la session</span>
              </label>
              <Link href="/" className="robot-link">
                Mot de passe oublié
              </Link>
            </div>

            <button
              type="submit"
              className="robot-btn"
              disabled={pending || !supabase}
            >
              {pending ? "Authentification…" : "Se connecter"}
              <span className="material-symbols-outlined text-[18px] align-middle">arrow_forward</span>
            </button>
          </form>

          <p className="robot-help">
            Aucun compte ? Contactez l’administrateur système.
          </p>

          <details className="robot-first">
            <summary>Protocole première connexion</summary>
            <ol>
              <li>Utilisez l’adresse e-mail associée à votre compte TV+.</li>
              <li>Réinitialisez la clé d’accès si le système vous le demande.</li>
              <li>Sélectionnez votre vue métier pour accéder à vos priorités.</li>
            </ol>
          </details>
        </section>

        <section className="robot-login__guide" aria-labelledby="guide-title">
          <div className="robot-login__eye">
            <div className="tvos-regard tvos-regard--compact" role="img" aria-label="Œil TV+A OS — accès sécurisé" data-regard>
              <div className="tvos-regard-stage" aria-hidden="true">
                <div className="tvos-regard-eye" data-regard-eye>
                  <div className="tvos-regard-layer" />
                  <div className="tvos-regard-iris-wrap">
                    <div className="tvos-regard-layer tvos-regard-iris" />
                    <div className="tvos-regard-pupil" />
                  </div>
                  <div className="tvos-regard-glow" />
                  <div className="tvos-regard-scan" />
                  <canvas className="tvos-regard-canvas" />
                </div>
              </div>
            </div>
          </div>
          <h2 id="guide-title">Du sujet à l’antenne,<br />avancez ensemble.</h2>
          <p className="robot-login__guide-intro">Découvrez les espaces de TV+A OS.<br />Chaque fonction retrouve ses outils et ses priorités.</p>

          <div className="robot-login__topics" role="tablist" aria-label="Fonctionnalités TV+A OS">
            {guides.map((g) => (
              <button
                type="button"
                key={g.key}
                id={`guide-tab-${g.key}`}
                role="tab"
                aria-selected={activePanel === g.key}
                aria-controls={`guide-panel-${g.key}`}
                tabIndex={activePanel === g.key ? 0 : -1}
                onClick={() => setActivePanel(g.key)}
              >
                <span className="material-symbols-outlined" aria-hidden="true">{g.icon}</span>
                <span>{g.title}</span>
              </button>
            ))}
          </div>

          {guides.map((g) => (
            <section
              key={g.key}
              id={`guide-panel-${g.key}`}
              className="robot-login__panel"
              role="tabpanel"
              aria-labelledby={`guide-tab-${g.key}`}
              tabIndex={0}
              hidden={activePanel !== g.key}
            >
              <h3>{g.heading}</h3>
              <p>{g.text}</p>
            </section>
          ))}

          <p className="robot-login__scope">
            Accès restreint selon les droits de votre compte système.
          </p>
        </section>
      </main>

      <footer className="robot-login__footer">TV+ A OS · Système Opérationnel Éditorial</footer>
    </main>
  );
}
