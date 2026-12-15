"use client";
import {useEffect,useRef,type ReactNode} from "react";
export function SequenceDialog({children,onDismiss,busy}:{children:ReactNode;onDismiss:()=>void;busy:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;if(!d)return;const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;const old=document.body.style.overflow;document.body.style.overflow="hidden";d.showModal();return()=>{d.close();document.body.style.overflow=old;previous?.focus()}},[]);
 return <dialog ref={ref} aria-labelledby="sequence-dialog-title" onCancel={e=>{e.preventDefault();if(!busy)onDismiss()}} className="m-auto max-h-[92dvh] w-[calc(100%_-_1rem)] max-w-5xl overflow-y-auto rounded-2xl border-0 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm">{children}</dialog>;
}
