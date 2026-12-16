"use client";
import Link from "next/link";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {AdminOverview} from "@/components/admin-overview";
import {RoleDashboard} from "@/components/role-dashboard";
import {CentralIndicators} from "@/components/central-indicators";
import {PageHeader} from "@/components/page-header";
import {ROLES} from "@/lib/roles";
import {presenceOf} from "@/lib/presence";
import {useTeamStore} from "@/lib/store";

function Attendance({hr}:{hr:boolean}){
 const members=useTeamStore(s=>s.members);
 const points=useTeamStore(s=>s.pointages);
 const counts=members.map(m=>presenceOf(m,points[m.id]));
 const stats=[["Présents","present"],["Départs enregistrés","parti"],["Sans pointage","absent"],["En congé","conge"],...(hr?[["Inactifs","inactif"]]:[])];
 return <>
 <PageHeader eyebrow="Collaborateurs" title={hr?"Ressources humaines":"Pointage du personnel"} description={hr?"Suivez les effectifs, les congés et les présences.":"Contrôlez les arrivées et les départs de la journée."} actions={<Link className="rounded-lg bg-blue-700 px-4 py-3 font-bold text-white" href={hr?"/collaborateurs":"/pointage"}>{hr?"Gérer le personnel":"Ouvrir le pointage"}</Link>}/>
 <div className="space-y-5 p-5 sm:p-8">
 <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([label,k])=><div key={k} className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-600">{label}</p><strong className="text-3xl">{counts.filter(v=>v===k).length}</strong></div>)}</div>
 <div className="flex flex-wrap gap-3">{hr&&<Link className="rounded-xl border bg-white p-4 font-bold" href="/pointage">Suivre les présences →</Link>}<Link className="rounded-xl border bg-white p-4 font-bold" href="/equipes">Annuaire des équipes →</Link></div>
 </div></>
}

export function DashboardHome(){
 const account=useTeamStore(s=>s.appRole);
 const roles=useTeamStore(s=>s.roleMetiers);
 const primary=useTeamStore(s=>s.roleMetier);
 const loaded=useTeamStore(s=>s.loaded);
 const [choice,select]=useState("");
 const router=useRouter();
 if(!loaded)return <p role="status" className="p-6">Chargement de votre espace de travail…</p>;
 if(!account||account==="en_attente")return <p role="status" className="p-6">Accès au tableau de bord en attente.</p>;
 const admin=account==="admin";
 const available=ROLES.filter(r=>admin||roles.includes(r.key));
 const options=[{key:"home",label:admin?"Administration générale":account==="rh"?"Ressources humaines":"Pointage"},...available,...(admin?[{key:"activity",label:"Activité éditoriale"}]:[])];
 const initial=admin?"home":primary&&roles.includes(primary)?primary:roles[0]||"home";
 const current=options.some(x=>x.key===choice)?choice:initial;
 const selected=available.find(r=>r.key===current);
 return <>
 <div className="mx-4 mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:mx-8">
 <label htmlFor="dashboard-role" className="text-sm font-bold text-navy">Tableau de bord</label>
 <select id="dashboard-role" value={current} onChange={e=>{const value=e.target.value;const role=available.find(r=>r.key===value);if(role)router.push("/roles/"+role.key);else select(value)}} className="min-h-11 min-w-0 max-w-full rounded-lg border px-3 py-2 font-semibold">
 {options.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}
 </select>
 {selected&&<Link href={"/roles/"+selected.key} className="ml-auto text-sm font-bold text-blue-700">Lien direct vers cet espace →</Link>}
 </div>
 {selected?<RoleDashboard key={selected.key} config={selected}/>:current==="activity"?<div className="p-5 sm:p-8"><CentralIndicators/></div>:admin?<AdminOverview/>:<Attendance hr={account==="rh"}/>}
 </>;
}