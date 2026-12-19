"use client";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import {groupTotal,type ControlGroup} from "@/lib/admin-control";
import {useTeamStore} from "@/lib/store";
import {PageHeader} from "./page-header";
import {AdminControlCenter,RecentActivity} from "./admin-control-center";

const card="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm";
const link="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50";
export function AdministrativeDesk(){
 const [operations,setOperations]=useState(false);
 const [groups,setGroups]=useState<ControlGroup[]>([]);
 const [pending,setPending]=useState<number|null>(null);
 const [busy,setBusy]=useState(true);
 const [stamp,setStamp]=useState("");
 const latest=useRef(0);
 const refresh=useCallback(async()=>{
  const id=++latest.current;
  setBusy(true);
  const [actions,requests]=await Promise.allSettled([
   authenticatedRequest("/api/admin/control?view=records&actionsOnly=true"),
   authenticatedRequest("/api/admin/inscriptions?status=pending&page=1")
  ]);
  if(id!==latest.current)return;
  const records=actions.status==="fulfilled"?(actions.value as {groups?:ControlGroup[]})?.groups:null;
  const total=requests.status==="fulfilled"?(requests.value as {total?:number})?.total:null;
  setGroups(Array.isArray(records)?records:[]);
  setPending(typeof total==="number"?total:null);
  setStamp(new Date().toLocaleTimeString("fr-FR",{timeZone:"Africa/Libreville"}));
  setBusy(false);
 },[]);
 useEffect(()=>{
  if(operations)return;
  const update=()=>{if(!document.hidden)void refresh()};
  void refresh();const timer=setInterval(update,120000);
  window.addEventListener("focus",update);
  return ()=>{++latest.current;clearInterval(timer);window.removeEventListener("focus",update)};
 },[refresh,operations]);
 const count=useTeamStore(s=>s.error?null:s.members.length);
 if(operations)return <><button className={link+" m-4"} onClick={()=>setOperations(false)}>← Administration générale</button><AdminControlCenter/></>;
 const queues=[
  {label:"Inscriptions",n:pending,path:"/administration/inscriptions",hint:"Vérifier les demandes de fiche"},
  {label:"Comptes en attente",n:groupTotal(groups,"collaborateurs"),path:"/collaborateurs?tab=accounts&etat=attente",hint:"Examiner les accès en attente ou suspendus"},
  {label:"Incidents actifs",n:groupTotal(groups,"incidents"),path:"/administration/actions?filter=incidents",hint:"Consulter les alertes de supervision"},
  {label:"Échéances dépassées",n:groupTotal(groups,"retards"),path:"/administration/actions?filter=retards",hint:"Relancer les responsables"}
 ];
 const overdue=groups.filter(g=>g.filter==="retards").flatMap(g=>g.items.map(i=>({...i,source:g.label}))).sort((a,b)=>(a.date||"").localeCompare(b.date||"")).slice(0,5);
 const controls=[
  ["Personnel",count==null?"Annuaire et dossiers":count+" fiches chargées","/collaborateurs"],
  ["Comptes et invitations","Créer ou modifier un accès","/collaborateurs?tab=accounts"],
  ["Ressources humaines","Congés et dossiers incomplets","/dashboard/rh"],
  ["Pointage","Arrivées et départs","/dashboard/pointage"],
  ["Permissions","Contrôler les autorisations","/administration/permissions"],
  ["Système","Vérifier les services","/administration/systeme"]
 ];
 return <>
  <PageHeader eyebrow="TV+ AOS" title="Administration générale" description="Demandes, accès et suivi des équipes" actions={<button className={link} onClick={()=>setOperations(true)}>Supervision éditoriale →</button>}/>
  <div className="space-y-5 p-4 sm:p-6">
   <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">À traiter</h2>
    <button className={link} disabled={busy} onClick={()=>void refresh()}>{busy?"Actualisation…":"Actualiser · "+stamp+" Libreville"}</button>
   </div>
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{queues.map(q=><Link className={card+" hover:border-blue-400"} href={q.path} key={q.path}>
    <span className="text-sm font-semibold">{q.label}</span><strong className={"my-2 block text-3xl "+(q.n?"text-red-700":"text-slate-700")}>{q.n??(busy?"…":"—")}</strong>
    <span className="text-sm text-slate-600">{q.n==null&&!busy?"Données indisponibles":q.hint} →</span>
   </Link>)}</div>
   <div className="grid gap-4 xl:grid-cols-2">
    <section className={card}><h2 className="mb-3 text-lg font-bold">Gestion administrative</h2>
     <div className="grid gap-2 sm:grid-cols-2">{controls.map(([title,hint,path])=><Link className={link} key={path} href={path}>{title}<span className="block text-xs font-normal text-slate-600">{hint}</span></Link>)}</div>
    </section>
    <section className={card}><h2 className="mb-3 text-lg font-bold">Échéances les plus anciennes</h2>
     {queues[3].n==null?<p>{busy?"Chargement…":"Suivi incomplet, consultez le centre d’actions."}</p>:!overdue.length?<p>Aucun retard enregistré.</p>:overdue.map(i=><Link key={i.source+i.id} href={i.href} className="block border-b py-2 text-sm"><strong>{i.title}</strong><span className="block text-slate-600">{i.source} · {i.date&&new Date(i.date).toLocaleDateString("fr-FR",{timeZone:"Africa/Libreville"})}</span></Link>)}
     <Link className="mt-4 inline-block font-semibold text-blue-800" href="/administration/actions">Toutes les actions et validations →</Link>
    </section>
   </div>
   <RecentActivity compact/>
  </div>
 </>
}
