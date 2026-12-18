"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";

export function EditionQR({id,canManage=true,expanded=false}:{id:string;canManage?:boolean;expanded?:boolean}){
 const [qr,setQr]=useState(""),[url,setUrl]=useState(""),[busy,setBusy]=useState(false),[msg,setMsg]=useState("");
 const [open,setOpen]=useState(expanded),[closed,setClosed]=useState(false),[copied,setCopied]=useState(false);
 const pending=useRef(false),generation=useRef(0);
 useEffect(()=>{setQr("");setUrl("");setMsg("")},[id]);
 const show=useCallback(async(action:"read"|"open"|"close")=>{
  if(pending.current)return;
  pending.current=true;const request=++generation.current;
  setBusy(true);setMsg("");setCopied(false);
  try{
   const r=await authenticatedRequest("/api/production/audience-link",{method:"POST",body:JSON.stringify({edition:id,action}),feedback:action!=="read"}) as {url?:string;expiresAt?:string;closed?:boolean};
   if(request!==generation.current)return;
   if(!r.url){setQr("");setUrl("");setClosed(true);setMsg("Participation fermée.");return}
   const code=await import("qrcode");
   const image=await code.toDataURL(r.url,{width:800,margin:4,errorCorrectionLevel:"M"});
   if(request!==generation.current)return;
   setQr(image);setUrl(r.url);setClosed(false);
   setMsg(r.expiresAt?"Ouvert jusqu’au "+new Date(r.expiresAt).toLocaleString("fr-FR",{timeZone:"Africa/Libreville"}):"Participation ouverte.");
  }catch(e){if(request===generation.current){setQr("");setUrl("");setClosed(false);setMsg(e instanceof Error?e.message:"Lien indisponible.")}}
  finally{if(request===generation.current){pending.current=false;setBusy(false)}}
 },[id]);
 useEffect(()=>{if(open)void show("read");return()=>{++generation.current;pending.current=false}},[open,show]);
 const cls="rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-semibold text-blue-900";
 return <details className="text-slate-900" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
 <summary className={cls+" cursor-pointer"}>QR code du public</summary>
 <div className="mt-2 grid gap-2 rounded-xl bg-white p-3 text-sm text-slate-900">
 <p role="status">{busy?"Chargement…":msg}</p>
 {qr?<><img width={240} height={240} src={qr} alt="QR code de participation à cette édition" className="mx-auto max-w-full"/>
 <input className="w-full rounded-lg border p-2 text-xs" aria-label="Lien public" readOnly value={url} onFocus={e=>e.target.select()}/>
 <button type="button" className={cls} disabled={busy} onClick={()=>void navigator.clipboard.writeText(url).then(()=>setCopied(true)).catch(()=>setMsg("Copiez le lien affiché."))}>{copied?"Lien copié":"Copier le lien"}</button>
 <a className={cls} download={"TVplus-"+id+".png"} href={qr}>Télécharger le PNG</a>
 <a className={cls} href={url} target="_blank" rel="noopener noreferrer">Voir la page publique</a>
 {canManage&&<button type="button" className={cls} disabled={busy} onClick={()=>void show("close")}>Fermer les messages</button>}</>:closed&&canManage?<button type="button" className={cls} disabled={busy} onClick={()=>void show("open")}>Ouvrir les messages</button>:null}
 <button type="button" className={cls} disabled={busy} onClick={()=>void show("read")}>Actualiser le QR code</button>
 </div></details>
}
