"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import type {RoleKey} from "@/lib/types";
import {useAntennaFollow} from "@/lib/use-antenna-follow";
const paths:Partial<Record<RoleKey,string>>={responsable_production:"/production/supervision",chef_service_web:"/numerique/planning",directeur_information:"/production/supervision",president_directeur_general:"/rapports",redacteur_en_chef:"/production/conducteurs",chef_edition:"/production/conducteurs",presentateur:"/production/presentateur",realisateur:"/production/regie",community_manager:"/numerique",regie_son_image:"/production/scanner/plateau",maquilleuse:"/production/scanner/maquillage",secretariat:"/production/scanner/accueil",documentaliste:"/archives"};
const action:Partial<Record<RoleKey,string>>={responsable_production:"Superviser la production",chef_service_web:"Planning Web",presentateur:"Ouvrir le prompteur",realisateur:"Ouvrir la régie",chef_edition:"Ouvrir le conducteur",redacteur_en_chef:"Suivre le conducteur",regie_son_image:"Poste plateau",community_manager:"Espace numérique",directeur_information:"Superviser",president_directeur_general:"Voir les rapports",maquilleuse:"Poste maquillage",secretariat:"Poste accueil",documentaliste:"Médiathèque"};
const time=(s:number)=>[Math.floor(Math.abs(s)/60),Math.floor(Math.abs(s)%60)].map(n=>String(n).padStart(2,"0")).join(":");
export function RoleAntennaStatus({role,allowedPaths}:{role:RoleKey;allowedPaths:string[]}){
 const {editions,stale,offset,refresh}=useAntennaFollow(role);
 const [clock,setClock]=useState(Date.now());
 const e=editions[0];
 useEffect(()=>{if(!e?.live)return;const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer)},[e?.live]);
 if(!e)return null;
 const base=paths[role],url=base&&allowedPaths.includes(base)?base==="/production/conducteurs"?base+"/"+e.id:base==="/production/regie"||base==="/production/presentateur"?base+"?edition="+encodeURIComponent(e.id):base:null;
 const reporter=role==="journaliste"||role==="correspondant";
 const remaining=e.current?.startedAt?e.current.duration-Math.max(0,Math.floor((clock+offset-Date.parse(e.current.startedAt))/1000)):null;
 return <section className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Suivi de l’antenne">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><span className={"inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold "+(stale?"bg-amber-100 text-amber-900":e.live?"bg-red-100 text-red-700":"bg-slate-100 text-slate-700")}><span className={"h-2 w-2 rounded-full "+(e.live&&!stale?"animate-pulse bg-red-600":"bg-current")}/>{stale?"Synchronisation interrompue":e.live?"À L’ANTENNE":"DIRECT EN ATTENTE"}</span><h2 className="mt-2 text-xl font-bold text-slate-900">{e.name}</h2></div><div className="flex items-center gap-2">{url&&<Link className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white" href={url}>{action[role]}</Link>}<button className="rounded-lg border px-3 py-2 text-sm text-slate-700" onClick={()=>void refresh()}>Actualiser</button></div></div>
  {reporter?<p className="mt-3 text-sm text-slate-700">{e.assignment?"Votre séquence : "+e.assignment.title:"Aucune de vos séquences en cours ou à venir."}</p>:<div className="mt-3 grid gap-3 sm:grid-cols-3">{e.current&&<div><p className="text-xs font-semibold uppercase text-slate-500">Séquence en cours</p><p className="font-semibold text-slate-900">{e.current.title}</p></div>}{remaining!==null&&<div><p className="text-xs font-semibold uppercase text-slate-500">{stale?"Dernier état":remaining<0?"Dépassement":"Temps restant"}</p><p className="font-mono text-2xl font-bold text-slate-900">{remaining<0?"+":""}{time(remaining)}</p></div>}{e.next&&<div><p className="text-xs font-semibold uppercase text-slate-500">À suivre</p><p className="font-semibold text-slate-900">{e.next.title}</p></div>}</div>}
  {editions.length>1&&<p className="mt-2 text-xs text-slate-500">{editions.length-1} autre(s) conducteur(s) en cours ou en attente.</p>}
 </section>;
}
