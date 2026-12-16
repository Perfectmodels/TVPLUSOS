"use client";
import {useEffect,useRef,useState} from "react";
import {usePathname} from "next/navigation";
const EVENT="tvplus:confirm";
type Pending={message:string;resolve:(value:boolean)=>void;claimed:boolean};
export function confirmAction(message:string):Promise<boolean>{
 if(typeof window==="undefined")return Promise.resolve(false);
 return new Promise(resolve=>{
  const detail:Pending={message,resolve,claimed:false};
  window.dispatchEvent(new CustomEvent(EVENT,{detail}));
  if(!detail.claimed)resolve(false);
 });
}
export function ActionConfirmation(){
 const dialog=useRef<HTMLDialogElement>(null),pending=useRef<Pending|null>(null),[message,setMessage]=useState("");
 const pathname=usePathname();
 function settle(value:boolean){
  const request=pending.current;pending.current=null;
  if(dialog.current?.open)dialog.current.close();
  request?.resolve(value);
 }
 useEffect(()=>{
  const onRequest=(event:Event)=>{
   const request=(event as CustomEvent<Pending>).detail;
   if(!request||typeof request.message!=="string"||typeof request.resolve!=="function")return;
   request.claimed=true;
   if(pending.current||!dialog.current){request.resolve(false);return;}
   pending.current=request;setMessage(request.message);
   try{dialog.current.showModal()}catch{pending.current=null;request.resolve(false)}
  };
  window.addEventListener(EVENT,onRequest);
  return()=>{window.removeEventListener(EVENT,onRequest);const request=pending.current;pending.current=null;if(dialog.current?.open)dialog.current.close();request?.resolve(false)};
 },[pathname]);
 return <dialog ref={dialog} aria-labelledby="action-confirm-title" aria-describedby="action-confirm-message" onCancel={e=>{e.preventDefault();settle(false)}} onClose={()=>{if(pending.current&&!dialog.current?.open)settle(false)}} className="fixed inset-0 m-auto w-[min(440px,calc(100vw-32px))] max-h-[90dvh] rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/65">
  <section className="p-6"><div className="flex items-center gap-3"><span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 font-bold text-blue-800">!</span><div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">TV+ AOS · Action</p><h2 id="action-confirm-title" className="text-lg font-bold text-navy">Confirmer l’action</h2></div></div>
  <p id="action-confirm-message" className="mt-4 whitespace-pre-line break-words text-sm leading-6 text-slate-700">{message}</p>
  <div className="mt-6 flex justify-end gap-3"><button type="button" autoFocus onClick={()=>settle(false)} className="rounded-lg border border-slate-300 px-4 py-2.5 font-semibold text-slate-700">Annuler</button><button type="button" onClick={()=>settle(true)} className="rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white">Confirmer</button></div></section>
 </dialog>;
}
