"use client";

import {createPortal} from "react-dom";
import { useCallback, useEffect, useState } from "react";

export type ToastKind = "success" | "error" | "warning" | "info";
export type ToastMessage = {
  id?: string;
  kind: ToastKind;
  title: string;
  description?: string;
  actionLabel?: string;
  action?: () => void;
};

const EVENT = "tvplus:toast";
export function notify(message: ToastMessage) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

type VisibleToast = ToastMessage & { id: string };
const icon: Record<ToastKind, string> = { success: "✓", error: "!", warning: "!", info: "i" };
const tone: Record<ToastKind, string> = {
  success: "border-emerald-300 bg-emerald-50 text-emerald-950",
  error: "border-red-300 bg-red-50 text-red-950",
  warning: "border-amber-300 bg-amber-50 text-amber-950",
  info: "border-blue-300 bg-blue-50 text-blue-950",
};

export function ToastViewport() {
  const [host,setHost]=useState<HTMLDialogElement|null>(null);
  useEffect(()=>{
    const sync=()=>{const open=Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]"));setHost(open[open.length-1]??null);};
    sync();const observer=new MutationObserver(sync);observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["open"]});
    return()=>observer.disconnect();
  },[]);
  const [items, setItems] = useState<VisibleToast[]>([]);
  const dismiss = useCallback((id: string) => setItems(current => current.filter(item => item.id !== id)), []);
  useEffect(() => {
    const onToast = (event: Event) => {
      const message = (event as CustomEvent<ToastMessage>).detail;
      if (!message || !["success", "error", "warning", "info"].includes(message.kind) || !message.title) return;
      const id = message.id ?? crypto.randomUUID();
      setItems(current => [...current.filter(item => item.id !== id), { ...message, id }].slice(-4));
    };
    window.addEventListener(EVENT, onToast);
    return () => window.removeEventListener(EVENT, onToast);
  }, []);

  useEffect(() => {
    const timers = items.filter(item => item.kind !== "error").map(item =>
      window.setTimeout(() => dismiss(item.id), item.kind === "success" ? 5500 : 8500)
    );
    return () => timers.forEach(window.clearTimeout);
  }, [items, dismiss]);

  const viewport=(
    <div aria-label="Notifications" className="pointer-events-none fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-[100] flex flex-col gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[min(420px,calc(100vw-40px))]">
      <style>{`@keyframes toastEnter{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}`}</style>
      {items.map(item => (
        <div key={item.id} role={item.kind === "error" ? "alert" : "status"}
          className={`pointer-events-auto rounded-2xl border p-4 shadow-xl ring-1 ring-black/5 motion-safe:animate-[toastEnter_.24s_ease-out_both] motion-reduce:transition-none ${tone[item.kind]}`}>
          <div className="flex items-start justify-between gap-3">
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-current/20 text-sm font-black">{icon[item.kind]}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{item.title}</p>
              {item.description && <p className="mt-1 text-sm leading-5">{item.description}</p>}<p className="mt-2 text-[10px] font-semibold uppercase tracking-wider opacity-60">TV+ AOS · Retour d’action</p>
            </div>
            <button type="button" aria-label="Fermer la notification" onClick={() => dismiss(item.id)}
              className="shrink-0 rounded-lg px-2 py-1 text-lg hover:bg-black/10">×</button>
          </div>
          {item.action && item.actionLabel && <button type="button" onClick={() => { item.action?.(); dismiss(item.id); }}
            className="mt-3 min-h-10 rounded-lg border border-current px-3 py-2 text-sm font-semibold hover:bg-black/5">
            {item.actionLabel}
          </button>}
        </div>
      ))}
    </div>
  );
  return host?.isConnected?createPortal(viewport,host):viewport;
}
