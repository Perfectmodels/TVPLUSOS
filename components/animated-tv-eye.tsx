"use client";

import { useState } from "react";

export function AnimatedTvEye({ compact = false }: { compact?: boolean }) {
  const [paused, setPaused] = useState(false);
  const [gifAvailable, setGifAvailable] = useState(true);
  return (
    <div className={`tv-eye-wrap relative mx-auto ${compact ? "w-28" : "w-full max-w-[420px]"}`}>
      {gifAvailable && <img src="/tv-eye.gif" alt="Œil bleu animé" onError={() => setGifAvailable(false)} className="w-full h-auto object-contain" />}
      {!gifAvailable && <svg viewBox="0 0 480 280" role="img" aria-label="Œil bleu animé de TV+A OS" className={`w-full drop-shadow-[0_12px_30px_rgba(12,55,140,.22)] ${paused ? "tv-eye-paused" : ""}`}>
        <defs>
          <radialGradient id="tvEyeIris"><stop offset="0" stopColor="#010d30"/><stop offset=".28" stopColor="#0643a9"/><stop offset=".56" stopColor="#037de5"/><stop offset=".79" stopColor="#083a8b"/><stop offset="1" stopColor="#03132e"/></radialGradient>
          <radialGradient id="tvEyeWhite"><stop stopColor="#fff"/><stop offset=".85" stopColor="#f7fbff"/><stop offset="1" stopColor="#d7e1ed"/></radialGradient>
          <linearGradient id="tvEyeSkin" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#e8a489"/><stop offset=".55" stopColor="#f5c5ae"/><stop offset="1" stopColor="#b66e55"/></linearGradient>
          <clipPath id="tvEyeOpening"><path d="M 30 140 Q 238 -42 450 140 Q 242 314 30 140Z"/></clipPath>
        </defs>
        <path d="M18 141 Q 232 -75 464 140 Q 239 353 18 141Z" fill="url(#tvEyeSkin)" />
        <g clipPath="url(#tvEyeOpening)">
          <path d="M30 140 Q238 -42 450 140 Q242 314 30 140Z" fill="url(#tvEyeWhite)" />
          <g className="tv-eye-gaze">
            <circle cx="240" cy="140" r="105" fill="#092554"/>
            <circle cx="240" cy="140" r="100" fill="url(#tvEyeIris)"/>
            {Array.from({ length: 64 }, (_, i) => {
              const a = i * Math.PI / 32;
              const x1 = 240 + 48 * Math.cos(a), y1 = 140 + 48 * Math.sin(a);
              const x2 = 240 + (82 + (i % 5) * 3) * Math.cos(a + .015), y2 = 140 + (82 + (i % 5) * 3) * Math.sin(a + .015);
              return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={i % 3 === 0 ? "#b9eaff" : "#2ca2ff"} strokeWidth={i % 4 === 0 ? 2.3 : 1} opacity={i % 3 === 0 ? .8 : .5}/>;
            })}
            <circle cx="240" cy="140" r="43" fill="#020914"/>
            <ellipse cx="202" cy="100" rx="19" ry="11" fill="#fff" opacity=".75" transform="rotate(-30 202 100)"/>
            <circle cx="270" cy="179" r="6" fill="#fff" opacity=".65"/>
          </g>
        </g>
        <path d="M30 140 Q238 -42 450 140" fill="none" stroke="#8b493f" strokeWidth="7" strokeLinecap="round"/>
        <path d="M30 140 Q242 314 450 140" fill="none" stroke="#b06c58" strokeWidth="5" strokeLinecap="round"/>
        {Array.from({ length: 25 }, (_, i) => {
          const t = i / 24, x = 42 + 395 * t, y = 140 - 91 * Math.sin(Math.PI * t);
          return <path key={i} d={`M${x} ${y} q${(t-.5)*16} -${16+23*Math.sin(Math.PI*t)} ${(t-.5)*30} -${23+24*Math.sin(Math.PI*t)}`} stroke="#30201e" strokeWidth="2.1" fill="none" strokeLinecap="round"/>;
        })}
        <path className="tv-eye-upper" d="M15 0 H465 V140 Q240 -28 15 140 Z" fill="url(#tvEyeSkin)"/>
        <path className="tv-eye-lower" d="M15 280 H465 V140 Q240 310 15 140 Z" fill="url(#tvEyeSkin)"/>
      </svg>}
      {!gifAvailable && <button type="button" onClick={() => setPaused(v => !v)} aria-label={paused ? "Activer l'animation de l'œil" : "Mettre l'animation de l'œil en pause"} className="absolute bottom-0 right-0 rounded-full border border-slate-300/40 bg-slate-950/60 px-3 py-1 text-[10px] font-medium text-white backdrop-blur">{paused ? "Animer" : "Pause"}</button>}
      <style jsx>{`
        .tv-eye-gaze { transform-origin: 240px 140px; animation: gaze 9s ease-in-out infinite; }
        .tv-eye-upper { transform-origin: 240px 0px; animation: upperBlink 7s ease-in-out infinite; }
        .tv-eye-lower { transform-origin: 240px 280px; animation: lowerBlink 7s ease-in-out infinite; }
        .tv-eye-paused .tv-eye-gaze, .tv-eye-paused .tv-eye-upper, .tv-eye-paused .tv-eye-lower { animation-play-state: paused; }
        @keyframes gaze { 0%, 18%, 70%, 100% { transform: translate(0,0); } 25%, 36% { transform: translate(-11px, 3px); } 45%, 58% { transform: translate(12px,-2px); } }
        @keyframes upperBlink { 0%, 27%, 32%, 63%, 68%, 100% { transform: translateY(-112%); } 29%, 65% { transform: translateY(0); } }
        @keyframes lowerBlink { 0%, 27%, 32%, 63%, 68%, 100% { transform: translateY(112%); } 29%, 65% { transform: translateY(0); } }
        @media (prefers-reduced-motion: reduce) { .tv-eye-gaze, .tv-eye-upper, .tv-eye-lower { animation: none; } .tv-eye-upper { transform: translateY(-112%); } .tv-eye-lower { transform: translateY(112%); } }
      `}</style>
    </div>
  );
}
