"use client";
import {useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
export function EditionQR({id}:{id:string}){
 const [qr,setQr]=useState(""),[url,setUrl]=useState(""),[busy,setBusy]=useState(false),[msg,setMsg]=useState("");
 async function show(action:"read"|"open"|"close"){
 setBusy(true);setMsg("");setQr("");setUrl("");
 try{
 const r=await authenticatedRequest("/api/production/audience-link",{method:"POST",body:JSON.stringify({edition:id,action})}) as {path?:string;expiresAt:string};
 if(!r.path){setMsg("Participation fermée.");return}
 const link=location.origin+r.path;
 const code=await import("qrcode");
 setQr(await code.toDataURL(link,{width:800,margin:4}));setUrl(link);
 setMsg("Ouvert jusqu’au "+new Date(r.expiresAt).toLocaleString("fr-FR",{timeZone:"Africa/Libreville"}));
 }catch{setMsg("Lien indisponible. Vérifiez la participation dans Messages du public.")}finally{setBusy(false)}
 }
 const cls="rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-semibold text-blue-900";
 return <details className="text-slate-900" onToggle={e=>{if(e.currentTarget.open&&!busy)void show("read")}}>
 <summary className={cls+" cursor-pointer"}>QR code du public</summary>
 <div className="mt-2 grid gap-2 rounded-xl bg-white p-3 text-sm text-slate-900">
 <p role="status">{busy?"Chargement…":msg}</p>
 {qr?<><img width={200} height={200} src={qr} alt="QR code de participation à cette édition"/>
 <a className={cls} download={"TVplus-"+id+".png"} href={qr}>Télécharger le PNG</a>
 <a className={cls} href={url} target="_blank" rel="noopener noreferrer">Voir la page publique</a>
 <button type="button" className={cls} onClick={()=>void show("close")}>Fermer les messages</button></>:<button type="button" className={cls} disabled={busy} onClick={()=>void show("open")}>Ouvrir les messages</button>}
 </div></details>
}