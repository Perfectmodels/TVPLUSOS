"use client";
import { OpticalIris } from "./optical-iris";
export function AnimatedTvEye({compact=false}:{compact?:boolean}) {
  return <div className={`mx-auto ${compact?"w-full max-w-[130px]":"w-full max-w-[420px]"}`}><OpticalIris compact={compact}/></div>;
}
