"use client";

import { useEffect } from "react";

const WELCOME_INTRO_STYLE = `
  .tvos-intro { display:flex; flex-direction:column; position:fixed; inset:0; width:100%; max-width:none; height:100%; height:100svh; max-height:none; margin:0; padding:0; border:0; color:#f0f6ff; background:#020510; overflow-y:auto; overflow-x:hidden; font-family:Inter, sans-serif; isolation:isolate; opacity:1; transition:transform .35s cubic-bezier(.16,1,.3,1),filter .35s ease; }
  .tvos-intro *, .tvos-intro *::before, .tvos-intro *::after { box-sizing:border-box; min-width:0; }
  .tvos-intro [hidden] { display:none!important; }
  .tvos-intro__aurora { position:absolute; inset:-20%; z-index:-1; pointer-events:none; background:
    radial-gradient(closest-side at 18% 24%, rgb(23 129 235 / .20), transparent 72%),
    radial-gradient(closest-side at 82% 18%, rgb(0 191 165 / .12), transparent 70%),
    radial-gradient(closest-side at 68% 82%, rgb(123 97 255 / .14), transparent 74%);
    filter:blur(30px); animation:tvos-intro-aurora 20s ease-in-out infinite alternate; }
  @keyframes tvos-intro-aurora { 0% { transform:translate3d(-2%,-1%,0) scale(1); } 100% { transform:translate3d(2%,2%,0) scale(1.08); } }
  .tvos-intro__luminous {
    background:linear-gradient(96deg,#eaf6ff 0%,#a6e2ff 18%,#5fc3ff 42%,#b7f0ff 62%,#eaf6ff 82%,#7fd4ff 100%);
    background-size:240% auto;
    -webkit-background-clip:text; background-clip:text; color:transparent!important;
    text-shadow:0 0 32px rgb(79 171 255 / .22);
    animation:tvos-intro-shimmer 8s linear infinite; }
  @keyframes tvos-intro-shimmer { to { background-position:240% center; } }
  .tvos-intro__header { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:clamp(20px,4vw,40px) clamp(22px,5vw,72px); }
  .tvos-intro__brand { font-size:22px; color:#f0f6ff!important; }
  .tvos-intro__scene { position:relative; z-index:1; display:grid; grid-template-columns:minmax(0,1.2fr) minmax(0,1fr); align-items:center; gap:clamp(24px,5vw,80px); width:min(1200px,100%); margin:auto; padding:12px clamp(22px,4vw,48px) 24px; }
  .tvos-intro__content { position:relative; padding:clamp(18px,2.4vw,28px); border-radius:20px; }
  .tvos-intro h1 { margin:0; font-size:clamp(36px,4.2vw,56px); line-height:1.08; font-weight:750; letter-spacing:-.035em; text-wrap:balance; }
  .tvos-intro h1 span { color:#9ddfff; text-shadow:0 0 16px rgb(79 171 255 / .16); animation:tvos-intro-shimmer 8s linear infinite; }
  .tvos-intro__content > p:first-of-type { max-width:42ch; margin:22px 0 30px; color:#c6dcf8; font-size:clamp(15px,1.6vw,18px); line-height:1.7; }
  .tvos-intro__actions { display:flex; flex-direction:column; align-items:flex-start; gap:12px; }
  .tvos-intro__button { min-height:48px; max-width:100%; display:inline-flex; align-items:center; justify-content:center; gap:10px; padding:13px 22px; border-radius:8px; font-size:14px; font-weight:650; cursor:pointer; }
  .tvos-intro__button--primary { background:#a9e7ff; color:#06213e; }
  .tvos-intro__button--primary:hover { background:#d5f3ff; }
  .tvos-intro__status { margin:18px 0 0; max-width:40ch; min-height:40px; font-size:13px; line-height:1.7; color:#a2bad8; }
  .tvos-intro__signature { margin:0; padding:20px 24px 28px; text-align:center; font-size:13px; color:#a2bad8; }

  .tvos-regard { position:relative; display:block; width:100%; aspect-ratio:1; min-width:0; min-height:0; overflow:hidden; border-radius:50%; background:#020510; color-scheme:dark; isolation:isolate; }
  .tvos-regard-stage { position:absolute; inset:0; display:grid; place-items:center; }
  .tvos-regard-eye { position:relative; width:100%; aspect-ratio:1; --ix:0; --iy:0; animation:tvos-regard-breathe 7s ease-in-out infinite; }
  .tvos-regard-layer { position:absolute; inset:0; background:url('/images/regard-eye-741555bffeba.jpg') center / 100% 100% no-repeat; }
  .tvos-regard-iris { transform-origin:49.8% 45.8%; -webkit-mask-image:radial-gradient(circle at 49.8% 45.8%,#000 31%,transparent 37%); mask-image:radial-gradient(circle at 49.8% 45.8%,#000 31%,transparent 37%); animation:tvos-regard-spin 60s linear infinite; }
  .tvos-regard-iris-wrap { position:absolute; inset:0; transform:translate(calc(var(--ix) * 1.6%),calc(var(--iy) * 1.6%)); transition:transform .25s ease-out; }
  .tvos-regard-pupil { position:absolute; left:49.8%; top:45.8%; width:23.6%; aspect-ratio:1; margin:-11.8% 0 0 -11.8%; border-radius:50%; background:radial-gradient(circle,#000 72%,transparent 100%); animation:tvos-regard-dilate 5.5s ease-in-out infinite; }
  .tvos-regard-glow { position:absolute; inset:0; mix-blend-mode:screen; pointer-events:none; background:radial-gradient(circle at 49.8% 45.8%,transparent 20%,rgb(60 170 255 / .28) 38%,transparent 48%); animation:tvos-regard-pulse 5.5s ease-in-out infinite; }
  .tvos-regard-hud { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; mix-blend-mode:screen; }
  .tvos-regard-hud g { transform-origin:600px 600px; }
  .tvos-regard-ring-one { animation:tvos-regard-spin 40s linear infinite; }
  .tvos-regard-ring-two { animation:tvos-regard-spin 28s linear infinite reverse; }
  .tvos-regard-ring-three { animation:tvos-regard-spin 90s linear infinite; }
  .tvos-regard-scan { position:absolute; inset:0; pointer-events:none; mix-blend-mode:screen; background:linear-gradient(180deg,transparent,rgb(90 190 255 / .22),transparent) 0 -20% / 100% 14% no-repeat; -webkit-mask-image:radial-gradient(circle,#000 38%,transparent 40%); mask-image:radial-gradient(circle,#000 38%,transparent 40%); animation:tvos-regard-scan 6s ease-in-out infinite; }
  .tvos-regard-canvas { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }
  .tvos-regard[data-regard-paused] * { animation-play-state:paused!important; }
  @keyframes tvos-regard-spin { to { transform:rotate(360deg); } }
  @keyframes tvos-regard-dilate { 0%,100% { transform:scale(1); } 45%,60% { transform:scale(1.14); } }
  @keyframes tvos-regard-pulse { 0%,100% { opacity:.55; } 50% { opacity:1; } }
  @keyframes tvos-regard-breathe { 0%,100% { filter:brightness(.95) saturate(1); } 50% { filter:brightness(1.12) saturate(1.2); } }
  @keyframes tvos-regard-scan { 0% { background-position:0 -20%; opacity:0; } 15%,85% { opacity:1; } 100% { background-position:0 120%; opacity:0; } }
  @media(prefers-reduced-motion:reduce) { .tvos-regard *, .tvos-regard.is-speaking * { animation:none!important; transition:none!important; } }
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
          const distance = Math.random() * .8;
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
          const y = height / 2 + Math.sin(particle.angle) * particle.radius * height * .98;
          const alpha = .35 + .65 * Math.abs(Math.sin(now * .002 + particle.phase));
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
        try { context = canvas.getContext('2d'); } catch { /* The CSS eye also works without a canvas. */ }
        const state = { eye, context, width:0, height:0, visible:!intersection, lastWander:0, lastPaint:0, particles:Array.from({length:root.classList.contains('tvos-regard--compact') ? 24 : 70}, () => ({angle:Math.random()*Math.PI*2,radius:.4+Math.random()*.2,speed:(Math.random()*.0035+.0008)*(Math.random()<.5?-1:1),size:Math.random()*1.6+.4,phase:Math.random()*Math.PI*2})) };
        eyes.set(root, state);
        const size = () => {
          const rect = canvas.getBoundingClientRect();
          const ratio = Math.min(devicePixelRatio || 1, 1.5);
          state.width = canvas.width = Math.min(960, Math.round(rect.width * ratio));
          state.height = canvas.height = Math.min(960, Math.round(rect.height * ratio));
          schedule();
        };
        if ('ResizeObserver' in window) new ResizeObserver(size).observe(root); else addEventListener('resize', size, {passive:true});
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
    }, {passive:true});
    document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(frameId); frameId=0; } else schedule(); });
    reducedMotion.addEventListener('change', () => { for (const [root] of eyes) root.toggleAttribute('data-regard-paused', reducedMotion.matches); if (reducedMotion.matches) { cancelAnimationFrame(frameId); frameId=0; } else schedule(); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once:true}); else boot();
  })();
`;

export default function HomePage() {
  useEffect(() => {
    const el = document.createElement('script');
    el.textContent = REGARD_BOOT_JS;
    document.head.appendChild(el);
    return () => { if (el.parentNode) el.parentNode.removeChild(el); };
  }, []);

  return (
    <main
      id="tvos-welcome-intro"
      className="tvos-intro"
      aria-labelledby="tvos-intro-title"
      aria-describedby="tvos-intro-description"
      data-state="loading"
      data-intro-active
      data-destination="/login"
    >
      <style jsx>{WELCOME_INTRO_STYLE}</style>
      <script dangerouslySetInnerHTML={{ __html: REGARD_BOOT_JS }} />
      <div className="tvos-intro__aurora" aria-hidden="true"></div>
      <div className="tvos-intro__header">
        <span className="tvos-intro__brand">
          TV<span style={{ color: "#0057D9" }}>+</span>A OS
        </span>
      </div>
      <div className="tvos-intro__scene">
        <div className="tvos-intro__eye">
          <div className="tvos-regard" role="img" aria-label="Œil TV+A OS" data-regard>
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
        <div className="tvos-intro__content">
          <h1 id="tvos-intro-title">Bienvenue dans<span className="tvos-intro__luminous"> TV+A OS.</span></h1>
          <p id="tvos-intro-description">L’espace partagé de TV+ Afrique, de la rédaction à l’antenne.</p>
          <div className="tvos-intro__actions">
            <noscript>
              <a href="/login" className="tvos-intro__button tvos-intro__button--primary">
                Ouvrir la connexion
              </a>
            </noscript>
          </div>
          <p id="tvos-intro-status" className="tvos-intro__status" role="status" aria-live="polite" hidden />
        </div>
      </div>
      <p className="tvos-intro__signature">Informer. Coordonner. Inspirer.</p>
      <audio id="tvos-intro-audio" preload="auto" autoPlay>
        <source src="/media/audio-oeil.mp3" type="audio/mpeg" />
      </audio>
    </main>
  );
}
