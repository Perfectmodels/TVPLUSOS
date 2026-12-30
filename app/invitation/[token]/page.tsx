"use client";
import {invitationText,guestArrival,GUEST_STUDIO_LOCATION} from "@/lib/guest-whatsapp";
import Image from "next/image";
import {useEffect,useState} from "react";
type Invitation={available:boolean;name:string;show:string;date:string;response:string;topics?:string;slot?:string;presenter?:string;stage?:string;arrival?:string;location?:string};
export default function InvitationPage({params}:{params:{token:string}}){
 const [data,setData]=useState<Invitation|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [image,setImage]=useState("");
 async function pass(){
   setBusy(true);setError("");
   try{
     const r=await fetch(endpoint,{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"pass"})});
     const d=await r.json();if(!r.ok||!d.image)throw Error(d.error||"Pass indisponible.");setImage(d.image);
   }catch(e){setError(e instanceof Error?e.message:"Pass indisponible.")}
   finally{setBusy(false)}
 }
 const endpoint="/api/invitation/"+encodeURIComponent(params.token);
 useEffect(()=>{const c=new AbortController();void fetch(endpoint,{cache:"no-store",signal:c.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);setData(d)}).catch(e=>{if(!c.signal.aborted)setError(e instanceof Error?e.message:"Invitation indisponible.")});return()=>c.abort()},[endpoint]);
 async function respond(confirm:boolean){if(busy)return;setBusy(true);setError("");try{const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm})});const d=await r.json();if(!r.ok)throw Error(d.error);setData(v=>v?{...v,response:d.response}:v)}catch(e){setError(e instanceof Error?e.message:"Réponse non enregistrée.")}finally{setBusy(false)}}
 return <main className="min-h-screen bg-slate-100 p-5"><article className="mx-auto mt-8 max-w-lg space-y-5 rounded-2xl bg-white p-6 shadow-sm"><header className="rounded-xl bg-navy p-5 text-white"><small>TV+ Afrique</small><h1 className="text-2xl font-bold">Votre invitation</h1></header>{error&&<p role="alert" className="text-red-800">{error}</p>}{data?<><h2 className="text-xl font-bold">Bonjour {data.name}</h2><p>{invitationText(data.show+(data.slot?" · "+data.slot:""),data.date)}</p>
 <section className="rounded-xl border border-slate-200 p-4 space-y-3">
 <h3 className="font-bold text-navy">Votre édition</h3>
 {data.slot&&<p className="text-sm"><b>Heure de diffusion :</b> {data.slot} (Libreville)</p>}
 <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-950 space-y-1"><p className="font-semibold">Convocation au studio</p><p><b>Heure de présentation :</b> {data.arrival||guestArrival(data.slot||"",data.date)||"À confirmer par la production"} (heure de Libreville)</p><p><b>Lieu :</b> {data.location||GUEST_STUDIO_LOCATION}</p><p className="text-xs">Présentez-vous une heure avant la diffusion.</p></div>
 {data.presenter&&<p className="text-sm"><b>Présentateur :</b> {data.presenter}</p>}
 {data.topics&&<div><b className="text-sm">Thématiques</b><ul className="list-disc pl-5 text-sm space-y-1 mt-1">{data.topics.split("\n").filter(Boolean).map((t,i)=><li key={i}>{t}</li>)}</ul></div>}
 </section>{data.response==="pending"?<div className="space-y-3"><button disabled={busy} className="w-full rounded-lg bg-blue-700 p-3 font-bold text-white" onClick={()=>void respond(true)}>Je confirme ma participation</button><button disabled={busy} className="w-full rounded-lg border p-3" onClick={()=>void respond(false)}>Je ne suis pas disponible</button></div>:data.response==="confirmed"?<section className="space-y-4">
 <p role="status" className="font-semibold text-emerald-800">Votre participation est confirmée.</p>
 <div className="rounded-xl bg-slate-50 p-4"><b className="text-sm">Votre parcours le jour J</b><ol className="mt-3 grid gap-2 text-sm">{["Arrivée à TV+ Afrique","Accueil · scan du pass","Maquillage et préparation","Passage en plateau"].map((t,i)=><li key={i} className="flex items-center gap-2"><span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-bold text-blue-800">{i+1}</span>{t}</li>)}</ol></div>
 {image?<><Image unoptimized src={image} width={800} height={800} className="mx-auto w-full max-w-xs" alt="QR code personnel d’accès au plateau"/>
 <a className="block rounded-xl bg-blue-700 p-3 text-center font-bold text-white" href={image} download={"TVplus-pass-"+data.date+".png"}>Télécharger mon QR code</a>
 <p>Présentez ce code à l’accueil puis aux équipes du plateau. Ne le partagez pas.</p></>:data.available?
 <button className="w-full rounded-xl bg-blue-700 p-3 font-bold text-white" disabled={busy} onClick={pass}>{busy?"Préparation…":"Afficher mon QR code d’accès"}</button>:
 <p>Revenez sur ce lien le jour de l’émission pour télécharger votre QR code.</p>}
 </section>:<p role="status">{data.response==="declined"?"Votre indisponibilité a été enregistrée.":"Cette invitation a déjà été traitée."} Contactez notre équipe pour toute modification.</p>}</>:!error?<p>Chargement…</p>:null}</article></main>
}