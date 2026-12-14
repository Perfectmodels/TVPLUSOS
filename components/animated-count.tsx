"use client";

import { useEffect, useRef, useState } from "react";

export function AnimatedCount({value}:{value:number}) {
  const [shown,setShown] = useState(value);
  const previous = useRef(0);
  useEffect(() => {
    const start = previous.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || start === value) {
      previous.current = value;
      setShown(value);
      return;
    }
    const origin = performance.now();
    let frame: number;
    function tick(time:number) {
      const t = Math.min(1,Math.max(0,(time-origin)/540));
      previous.current = t === 1 ? value : Math.round(start+(value-start)*(1-(1-t)**3));
      setShown(previous.current);
      if(t<1) frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  },[value]);
  return <span className="tabular-nums"><span className="sr-only">{value.toLocaleString("fr-FR")}</span><span aria-hidden="true">{shown.toLocaleString("fr-FR")}</span></span>;
}
