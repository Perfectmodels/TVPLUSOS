"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

const ROBOT_CSS = `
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

  body { margin: 0; background: var(--robot-bg); color: var(--robot-text); overflow-x: hidden; font-family: "Rajdhani", system-ui, sans-serif; }
  * { box-sizing: border-box; }

  .robot-grid {
    position: fixed; inset: 0; z-index: 0; pointer-events: none;
    background-image:
      linear-gradient(rgba(0, 243, 255, 0.06) 1px, transparent 1px),
      linear-gradient(90deg, rgba(0, 243, 255, 0.06) 1px, transparent 1px),
      radial-gradient(circle at 50% 50%, rgba(0, 243, 255, 0.08) 1px, transparent 1px);
    background-size: 40px 40px, 40px 40px, 200px 200px;
    animation: robot-grid-move 20s linear infinite;
    mask-image: radial-gradient(circle at 50% 50%, black 25%, transparent 100%);
  }
  @keyframes robot-grid-move { 0% { background-position: 0 0; } 100% { background-position: 0 40px; } }

  .robot-scan {
    position: fixed; inset: 0; z-index: 12; pointer-events: none;
    background: linear-gradient(to bottom, transparent 0%, rgba(0, 243, 255, 0.04) 50%, transparent 51%, transparent 99%, rgba(0, 243, 255, 0.04) 100%);
    background-size: 100% 4px;
    animation: robot-scan 6s linear infinite; opacity: 0.5;
  }
  @keyframes robot-scan { 0% { background-position: 0 -100%; } 100% { background-position: 0 100%; } }

  .robot-vignette {
    position: fixed; inset: 0; z-index: 13; pointer-events: none;
    background: radial-gradient(circle at 50% 50%, transparent 35%, rgba(5, 5, 8, 0.95) 100%);
  }

  .robot-hologram {
    position: relative; z-index: 20; max-width: 1000px; margin: 0 auto; padding: 2rem 1rem;
    text-align: center;
  }

  .robot-eye-wrap {
    position: relative; width: min(620px, 85vw); aspect-ratio: 1; margin: 0 auto 3rem;
    border-radius: 50%; background: #020510; overflow: hidden; isolation: isolate;
    box-shadow: 0 0 60px rgba(0, 243, 255, 0.25), inset 0 0 40px rgba(0, 243, 255, 0.1);
    border: 2px solid var(--robot-border);
  }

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

  .robot-title {
    font-family: "Rajdhani", sans-serif; font-weight: 700; font-size: clamp(2.5rem, 6vw, 4.5rem);
    letter-spacing: 0.25em; text-transform: uppercase; margin: 0 0 1rem;
    background: linear-gradient(to right, var(--robot-cyan), var(--robot-magenta), var(--robot-blue));
    -webkit-background-clip: text; background-clip: text; color: transparent;
    filter: drop-shadow(0 0 12px rgba(0, 243, 255, 0.5));
    animation: robot-pulse 3s ease-in-out infinite;
  }
  @keyframes robot-pulse { 0%, 100% { opacity: 0.9; } 50% { opacity: 1; } }

  .robot-subtitle {
    font-family: "Share Tech Mono", monospace; font-size: 1rem; letter-spacing: 0.2em;
    color: var(--robot-text-dim); margin: 0 0 2.5rem; text-transform: uppercase; opacity: 0.8;
  }

  .robot-voice {
    font-family: "Share Tech Mono", monospace; font-size: 0.85rem; color: var(--robot-cyan);
    margin-bottom: 2rem; text-shadow: var(--robot-glow); display: flex; align-items: center; justify-content: center; gap: 0.6rem;
  }
  .robot-voice-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--robot-cyan); box-shadow: 0 0 8px var(--robot-cyan); animation: robot-blink 1s ease-in-out infinite; }
  @keyframes robot-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }

  .robot-countdown {
    font-family: "Share Tech Mono", monospace; font-size: 1.5rem; font-weight: 700;
    color: var(--robot-magenta); text-shadow: var(--robot-glow-magenta); margin-bottom: 2rem;
  }

  .robot-btn {
    position: relative; display: inline-flex; align-items: center; justify-content: center;
    background: transparent; border: 1px solid var(--robot-cyan); color: var(--robot-cyan);
    font-family: "Rajdhani", sans-serif; font-weight: 600; letter-spacing: 0.15em;
    text-transform: uppercase; padding: 1rem 2rem; border-radius: 4px; cursor: pointer;
    overflow: hidden; transition: all 0.3s ease; box-shadow: var(--robot-glow);
    text-decoration: none;
  }
  .robot-btn::before { content: ""; position: absolute; inset: 0; background: var(--robot-cyan); transform: scaleX(0); transform-origin: left; transition: transform 0.3s ease; z-index: -1; }
  .robot-btn:hover { color: #050508; box-shadow: 0 0 40px rgba(0, 243, 255, 0.8); letter-spacing: 0.25em; }
  .robot-btn:hover::before { transform: scaleX(1); }
  .robot-btn:disabled { opacity: 0.5; cursor: not-allowed; }

  .robot-hint {
    font-family: "Share Tech Mono", monospace; font-size: 0.7rem; letter-spacing: 0.15em;
    color: var(--robot-text-dim); margin-top: 1.5rem; text-transform: uppercase;
  }

  .robot-particles {
    position: fixed; inset: 0; z-index: 1; pointer-events: none; overflow: hidden;
  }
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
        const state = { eye, context, width: 0, height: 0, visible: !intersection, lastWander: 0, lastPaint: 0, particles: Array.from({ length: 70 }, () => ({ angle: Math.random() * Math.PI * 2, radius: 0.4 + Math.random() * 0.2, speed: (Math.random() * 0.0035 + 0.0008) * (Math.random() < 0.5 ? -1 : 1), size: Math.random() * 1.6 + 0.4, phase: Math.random() * Math.PI * 2 })) };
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

const VOICE_TEXT = "Bienvenue dans TV+ A OS. Système opérationnel éditorial de TV+ Afrique. Connexion requise pour accéder à votre espace de travail.";

export default function HomePage() {
  const [seconds, setSeconds] = useState(5);
  const [voiceReady, setVoiceReady] = useState(false);
  const redirectedRef = useRef(false);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    const synth = window.speechSynthesis;
    synthRef.current = synth;

    const speak = () => {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(VOICE_TEXT);
      u.lang = "fr-FR";
      u.rate = 0.95;
      u.pitch = 1.1;
      u.volume = 1;
      utteranceRef.current = u;

      u.onstart = () => setVoiceReady(true);
      u.onend = () => {
        setVoiceReady(false);
        if (!redirectedRef.current) {
          redirectedRef.current = true;
          window.location.href = "/login";
        }
      };
      u.onerror = () => {
        setVoiceReady(false);
        if (!redirectedRef.current) {
          redirectedRef.current = true;
          window.location.href = "/login";
        }
      };
      synth.speak(u);
    };

    speak();

    const timer = setInterval(() => {
      setSeconds((s) => {
        if (s <= 1) {
          clearInterval(timer);
          return 0;
        }
        return s - 1;
      });
    }, 1000);

    return () => {
      clearInterval(timer);
      if (synth) synth.cancel();
    };
  }, []);

  const goLogin = () => {
    if (redirectedRef.current) return;
    redirectedRef.current = true;
    if (synthRef.current) synthRef.current.cancel();
    window.location.href = "/login";
  };

  return (
    <main
      id="tvos-welcome-intro"
      className="robot-hologram min-h-screen flex flex-col items-center justify-center text-center"
      data-intro-active
    >
      <style jsx>{ROBOT_CSS}</style>
      <script dangerouslySetInnerHTML={{ __html: REGARD_BOOT_JS }} />

      <div className="robot-grid" aria-hidden="true" />
      <div className="robot-scan" aria-hidden="true" />
      <div className="robot-vignette" aria-hidden="true" />
      <div className="robot-particles" aria-hidden="true" />

      <div className="robot-eye-wrap">
        <div className="tvos-regard" role="img" aria-label="Œil TV+A OS — système vocal" data-regard>
          <div className="tvos-regard-stage" aria-hidden="true">
            <div className="tvos-regard-eye" data-regard-eye>
              <div className="tvos-regard-layer" />
              <div className="tvos-regard-iris-wrap">
                <div className="tvos-regard-layer tvos-regard-iris" />
                <div className="tvos-regard-pupil" />
              </div>
              <div className="tvos-regard-glow" />
              <svg className="tvos-regard-hud" viewBox="0 0 1200 1200" fill="none" stroke="#5cc8ff">
                <g className="tvos-regard-ring-one" strokeWidth={2} opacity={0.8}>
                  <circle cx="600" cy="600" r="545" strokeDasharray="2 14" opacity={0.6} />
                  <path d="M600 55A545 545 0 0 1 1060 310" strokeWidth={3} />
                  <path d="M140 890A545 545 0 0 1 100 700" strokeWidth={3} />
                </g>
                <g className="tvos-regard-ring-two" strokeWidth={2} opacity={0.35}>
                  <circle cx="600" cy="600" r="575" strokeDasharray="40 8 4 8" />
                  <path d="M290 1075A560 560 0 0 0 700 1150" strokeWidth={3} />
                  <path d="M1090 330A560 560 0 0 1 1150 520" strokeWidth={3} />
                </g>
                <g className="tvos-regard-ring-three" strokeWidth={1} opacity={0.5}>
                  <circle cx="600" cy="600" r="505" strokeDasharray="1 6" />
                </g>
              </svg>
              <div className="tvos-regard-scan" />
              <canvas className="tvos-regard-canvas" />
            </div>
          </div>
        </div>
      </div>

      <h1 className="robot-title">TV<span style={{ color: "#00f3ff" }}>+</span>A OS</h1>
      <p className="robot-subtitle">Système opérationnel éditorial TV+ Afrique</p>

      <div className="robot-voice">
        <span className="robot-voice-dot" aria-hidden="true" />
        {voiceReady ? "Système vocal actif..." : "Initialisation vocale..."}
      </div>

      <div className="robot-countdown">
        Accès connexion dans {seconds}s
      </div>

      <button className="robot-btn" onClick={goLogin} disabled={!voiceReady}>
        {voiceReady ? "Accéder à la connexion" : "Initialisation..."}
      </button>

      <p className="robot-hint">
        Redirection automatique vers la connexion
      </p>

      <div className="robot-hint" style={{ marginTop: "1rem" }}>
        <Link href="/login" className="motion-nav-link" style={{ color: "var(--robot-cyan)", textDecoration: "underline", textUnderlineOffset: "4px" }}>
          Connexion manuelle
        </Link>
      </div>
    </main>
  );
}
