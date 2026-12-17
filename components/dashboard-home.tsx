"use client";
import Link from "next/link";
import {useEffect} from "react";
import {useRouter} from "next/navigation";
import {defaultDashboard,dashboardOptions} from "@/lib/dashboard-navigation";
import {AccessDenied} from "@/components/access-denied";
import {ProductivityDesk} from "@/components/jri-desk";
import {AdminControlCenter} from "@/components/admin-control-center";
import {CentralIndicators} from "@/components/central-indicators";
import {PageHeader} from "@/components/page-header";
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

export function DashboardHome({view="home"}:{view?:"home"|"rh"|"pointage"|"activite"}){
 const account=useTeamStore(s=>s.appRole), roles=useTeamStore(s=>s.roleMetiers), primary=useTeamStore(s=>s.roleMetier),loaded=useTeamStore(s=>s.loaded);
 const router=useRouter();
 const destination=defaultDashboard(account,roles,primary);
 const redirect=loaded&&!!account&&account!=="en_attente"&&view==="home"&&destination!=="/dashboard";
 useEffect(()=>{if(redirect)router.replace(destination)},[redirect,destination,router]);
 if(!loaded||redirect)return <p role="status" className="p-6">Ouverture de votre espace de travail…</p>;
 if(!account||account==="en_attente")return <AccessDenied/>;
 const href=view==="home"?"/dashboard":"/dashboard/"+view;
 if(!dashboardOptions(account,roles).some(o=>o.href===href))return <AccessDenied/>;
 if(view==="activite")return <div className="p-5 sm:p-8"><PageHeader title="Activité éditoriale" description="Indicateurs de votre périmètre d’accès."/><CentralIndicators/></div>;
 if(view==="rh")return <><Attendance hr/><div className="p-4 sm:p-8"><ProductivityDesk/></div></>;
 if(view==="pointage")return <Attendance hr={false}/>;
 return <AdminControlCenter/>;
}
