"use client";

import { useEffect, useRef } from "react";

export function OpticalIris({ speaking = false, compact = false }: { speaking?: boolean; compact?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const eye = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!root.current || !eye.current || !canvas.current) return;
    const node: HTMLDivElement = root.current;
    const iris: HTMLDivElement = eye.current;
    const surface: HTMLCanvasElement = canvas.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let ctx: CanvasRenderingContext2D | null = null;
    try { ctx = surface.getContext("2d"); } catch { /* CSS remains available. */ }
    let frameId = 0, lastFrame = 0, lastPaint = 0, lastPointer = 0, lastWander = 0;
    let visible = !("IntersectionObserver" in window);
    const particles = Array.from({length: compact ? 24 : 70}, () => ({
      angle: Math.random()*Math.PI*2, radius:.4+Math.random()*.2,
      speed:(Math.random()*.0035+.0008)*(Math.random()<.5?-1:1),
      size:Math.random()*1.6+.4, phase:Math.random()*Math.PI*2,
    }));
    const active = () => visible && !document.hidden && !motion.matches && surface.width > 0 && getComputedStyle(node).visibility !== "hidden";
    const look = (x:number,y:number) => {
      iris.style.setProperty("--ix",x.toFixed(3)); iris.style.setProperty("--iy",y.toFixed(3));
    };
    const schedule = () => {
      node.toggleAttribute("data-regard-paused", !active());
      if (active() && !frameId) frameId = requestAnimationFrame(frame);
      if (!active() && frameId) { cancelAnimationFrame(frameId); frameId=0; }
    };
    function frame(now:number) {
      frameId=0;
      if (!active()) return;
      const delta=Math.min((now-lastFrame)/16.67,3)||1; lastFrame=now;
      if (now-lastPointer>2500 && now-lastWander>1800) {
        lastWander=now; const a=Math.random()*Math.PI*2, d=Math.random()*.8;
        look(Math.cos(a)*d,Math.sin(a)*d);
      }
      if (ctx && now-lastPaint>=30) {
        lastPaint=now; const w=surface.width,h=surface.height;
        ctx.clearRect(0,0,w,h); ctx.globalCompositeOperation="lighter";
        for(const p of particles) {
          p.angle+=p.speed*delta*2;
          const x=w/2+Math.cos(p.angle)*p.radius*w, y=h/2+Math.sin(p.angle)*p.radius*h*.98;
          const alpha=.35+.65*Math.abs(Math.sin(now*.002+p.phase));
          ctx.fillStyle="rgba(120,210,255,"+alpha.toFixed(2)+")";
          ctx.beginPath();ctx.arc(x,y,p.size*w/900,0,Math.PI*2);ctx.fill();
        }
      }
      schedule();
    }
    const resize=()=>{const r=surface.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.5);
      surface.width=Math.min(960,Math.round(r.width*d));surface.height=Math.min(960,Math.round(r.height*d));schedule();};
    const pointer=(event:PointerEvent)=>{if(!active())return;lastPointer=performance.now();
      const r=iris.getBoundingClientRect();if(!r.width||!r.height)return;
      const x=(event.clientX-r.left-r.width/2)/(r.width/2),y=(event.clientY-r.top-r.height/2)/(r.height/2);
      const length=Math.hypot(x,y)||1,clamp=Math.min(length,1)/length;look(x*clamp,y*clamp);};
    const io="IntersectionObserver" in window ? new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??false;schedule();}):null;
    const ro="ResizeObserver" in window ? new ResizeObserver(resize):null;
    io?.observe(node);ro?.observe(node);
    window.addEventListener("resize",resize);window.addEventListener("pointermove",pointer,{passive:true});
    document.addEventListener("visibilitychange",schedule);motion.addEventListener("change",schedule);
    resize();
    return()=>{cancelAnimationFrame(frameId);io?.disconnect();ro?.disconnect();window.removeEventListener("resize",resize);window.removeEventListener("pointermove",pointer);document.removeEventListener("visibilitychange",schedule);motion.removeEventListener("change",schedule);};
  },[compact]);

  return <div ref={root} className={`tvos-regard${compact?" tvos-regard--compact":""}${speaking?" is-speaking":""}`} role="img" aria-label="Œil animé de TV+A OS" data-regard>
    <div className="tvos-regard-stage" aria-hidden="true">
      <div ref={eye} className="tvos-regard-eye" data-regard-eye>
        <div className="tvos-regard-layer" />
        <div className="tvos-regard-iris-wrap"><div className="tvos-regard-layer tvos-regard-iris"/><div className="tvos-regard-pupil"/></div>
        <div className="tvos-regard-glow"/>
        <svg className="tvos-regard-hud" viewBox="0 0 1200 1200" fill="none" stroke="#5cc8ff" focusable="false">
          <g className="tvos-regard-ring-one" strokeWidth="2" opacity=".8"><circle cx="600" cy="600" r="545" strokeDasharray="2 14" opacity=".6"/><path d="M600 55A545 545 0 0 1 1060 310" strokeWidth="3"/><path d="M140 890A545 545 0 0 1 100 700" strokeWidth="3"/></g>
          <g className="tvos-regard-ring-two" strokeWidth="2" opacity=".7"><circle cx="600" cy="600" r="575" strokeDasharray="40 8 4 8" opacity=".35"/><path d="M290 1075A560 560 0 0 0 700 1150" strokeWidth="3"/><path d="M1090 330A560 560 0 0 1 1150 520" strokeWidth="3"/></g>
          <g className="tvos-regard-ring-three" strokeWidth="1" opacity=".5"><circle cx="600" cy="600" r="505" strokeDasharray="1 6"/></g>
        </svg>
        <div className="tvos-regard-scan"/><canvas ref={canvas} className="tvos-regard-canvas"/>
      </div>
    </div>
  </div>;
}
