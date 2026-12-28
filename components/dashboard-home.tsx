"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import {defaultDashboard,dashboardOptions} from "@/lib/dashboard-navigation";
import {AccessDenied} from "@/components/access-denied";
import {ROLE_BY_KEY} from "@/lib/roles";
import {AdministrativeDesk} from "@/components/administrative-desk";
import {CentralIndicators} from "@/components/central-indicators";
import {PageHeader} from "@/components/page-header";
import {presenceOf} from "@/lib/presence";
import {useTeamStore} from "@/lib/store";

export function Attendance({hr}:{hr:boolean}){
 const members=useTeamStore(s=>s.members),points=useTeamStore(s=>s.pointages);
 const reload=useTeamStore(s=>s.load),pointer=useTeamStore(s=>s.pointer),error=useTeamStore(s=>s.error);
 const [filter,setFilter]=useState(hr?"missing":"absent");
 const [query,setQuery]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 useEffect(()=>{
  const refresh=()=>{if(!document.hidden)void reload()};
  refresh();window.addEventListener("focus",refresh);
  const timer=setInterval(refresh,60000);
  return ()=>{clearInterval(timer);window.removeEventListener("focus",refresh)};
 },[reload]);
 const list=members.filter(m=>hr||m.statut==="actif").map(m=>{
  const gaps=[!m.matricule?.trim()&&"matricule",!m.telephone?.trim()&&"téléphone",!m.email?.trim()&&"courriel"].filter(Boolean);
  return {m,gaps,p:presenceOf(m,points[m.id])};
 });
 const choices=hr?[["missing","Fiches à compléter"],["actif","Actifs"],["conge","En congé"],["inactif","Inactifs"],["all","Tout le personnel"]]:
 [["absent","Sans pointage"],["present","Sur place"],["parti","Départs enregistrés"],["all","Effectif actif"]];
 const matches=(r:typeof list[number],key:string)=>key==="all"||(key==="missing"?r.gaps.length>0:hr?r.m.statut===key:r.p===key);
 const rows=list.filter(r=>matches(r,filter)&&[r.m.nom,r.m.matricule,ROLE_BY_KEY[r.m.role]?.label].join(" ").toLowerCase().includes(query.toLowerCase().trim()));
 async function mark(id:string,name:string,type:"arrivee"|"depart"){
  if(busy)return;
  setBusy(true);setNotice("");
  try{
   await pointer(id,type);
   const state=useTeamStore.getState();
   const time=state.pointages[id]?.[type];
   if(!state.error&&time)setNotice(name+" · "+(type==="arrivee"?"Arrivée":"Départ")+" à "+time);
  }finally{setBusy(false)}
 }
 return <>
 <PageHeader eyebrow="Administration" title={hr?"Ressources humaines":"Pointage du personnel"} description={hr?"Vérifiez les coordonnées, les matricules et les statuts du personnel.":"Journée du "+new Date().toLocaleDateString("fr-FR",{timeZone:"Africa/Libreville"})+" à Libreville. Une arrivée non enregistrée ne confirme pas une absence."} actions={<Link className="rounded-lg bg-blue-700 px-4 py-3 font-bold text-white" href={hr?"/collaborateurs":"/pointage"}>{hr?"Annuaire et dossiers":"Registre complet"}</Link>}/>
 <div className="space-y-4 p-4 sm:p-6">
 {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error} <button onClick={()=>void reload()} className="underline">Actualiser</button></p>}
 <div className={"grid grid-cols-2 gap-3 "+(hr?"lg:grid-cols-5":"lg:grid-cols-4")}>{choices.map(([k,label])=><button type="button" aria-pressed={filter===k} onClick={()=>setFilter(k)} key={k} className={"rounded-xl border p-4 text-left "+(filter===k?"border-blue-600 bg-blue-50 ring-1 ring-blue-600":"bg-white")}><span className="block text-sm font-medium text-slate-700">{label}</span><strong className="text-2xl text-slate-900">{error?"—":list.filter(r=>matches(r,k)).length}</strong></button>)}</div>
 {hr&&<div className="flex flex-wrap justify-between gap-2 text-sm"><p>Une fiche figure aussi dans les fiches à compléter si son matricule, son téléphone ou son courriel manque.</p><Link href="/dashboard/pointage" className="font-bold text-blue-800">Suivre les présences →</Link></div>}
 <section className="rounded-2xl border bg-white p-4 text-slate-900">
 <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold">{choices.find(c=>c[0]===filter)?.[1]} {!error&&"· "+rows.length}</h2>
 <input type="search" className="w-full rounded-lg border bg-white p-2 text-slate-900 sm:w-80" value={query} onChange={e=>setQuery(e.target.value)} aria-label="Rechercher un collaborateur" placeholder="Nom, matricule ou fonction"/></div>
 {notice&&!error&&<p role="status" className="my-2 rounded-lg bg-emerald-50 p-3 text-emerald-900">{notice}</p>}
 {!error&&!rows.length&&<p className="py-5 text-sm">{query?"Aucun résultat pour cette recherche.":"Aucun collaborateur dans cette catégorie."}</p>}
 {!error&&rows.map(({m,p,gaps})=>{
 const t=points[m.id];
 return <div key={m.id} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
 <div><strong>{m.nom}</strong><p className="text-sm text-slate-600">{m.matricule||"Sans matricule"} · {ROLE_BY_KEY[m.role]?.label||m.role}</p></div>
 {hr?<><span className="text-sm">{m.statut==="conge"?"En congé":m.statut==="inactif"?"Inactif":"Actif"}{gaps.length>0&&" · À renseigner : "+gaps.join(", ")}</span>
 <Link className="font-semibold text-blue-800" href={"/collaborateurs?fiche="+encodeURIComponent(m.id)}>Ouvrir le dossier →</Link></>:<>
 <span className="text-sm">{t?.arrivee?"Arrivée "+t.arrivee:"Sans pointage"}{t?.depart&&" · Départ "+t.depart}</span>
 {p!=="parti"&&<button disabled={busy} className="rounded-lg border border-blue-200 px-4 py-2 font-semibold text-blue-800 disabled:opacity-50" onClick={()=>void mark(m.id,m.nom,p==="present"?"depart":"arrivee")}>{p==="present"?"Pointer le départ":"Pointer l’arrivée"}</button>}</>}
 </div>})}
 </section></div></>
}

export function DashboardHome({view="home"}:{view?:"home"|"rh"|"pointage"|"activite"}){
 const account=useTeamStore(s=>s.appRole), roles=useTeamStore(s=>s.roleMetiers), primary=useTeamStore(s=>s.roleMetier),loaded=useTeamStore(s=>s.loaded);
 const router=useRouter();
 const destination=defaultDashboard(account,roles,primary);
 const redirect=loaded&&!!account&&account!=="en_attente"&&view==="home"&&account!=="admin"&&destination!=="/dashboard";
 useEffect(()=>{if(redirect)router.replace(destination)},[redirect,destination,router]);
 if(!loaded||redirect)return <p role="status" className="p-6">Ouverture de votre espace de travail…</p>;
 if(!account||account==="en_attente")return <AccessDenied/>;
 const href=view==="home"?"/dashboard":"/dashboard/"+view;
 if(!dashboardOptions(account,roles).some(o=>o.href===href))return <AccessDenied/>;
 if(view==="activite")return <div className="p-5 sm:p-8"><PageHeader title="Activité éditoriale" description="Indicateurs de votre périmètre d’accès."/><CentralIndicators/></div>;
 if(view==="rh")return <Attendance key="rh" hr/>;
 if(view==="pointage")return <Attendance key="pointage" hr={false}/>;
 return <AdministrativeDesk/>;
}

