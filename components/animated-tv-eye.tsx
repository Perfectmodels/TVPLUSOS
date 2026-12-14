"use client";
import { OpticalIris } from "./optical-iris";
export function AnimatedTvEye({compact=false}:{compact?:boolean}) {
  return <div className={`mx-auto ${compact?"w-28":"w-full max-w-[420px]"}`}><OpticalIris/></div>;
}
