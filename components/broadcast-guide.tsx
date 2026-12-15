"use client";
import Link from "next/link";
import {useTeamStore} from "@/lib/store";
import {canAccessProductionModule,canControlLive} from "@/lib/production";
type Step={title:string;live_state:string;workflow_state:string;presenter_ready:boolean;position:number}
export function BroadcastGuide({id,mode,rows,state}:{id:string;mode:string;rows:Step[];state?:string}){
 const role=useTeamStore(s=>s.appRole),roles=useTeamStore(s=>s.roleMetiers),denied=useTeamStore(s=>s.deniedModules);
 const control=canControlLive(role,roles);
 const live=rows.find(r=>r.live_state==="antenne");
 const next=[...rows].sort((a,b)=>a.position-b.position).find(r=>["pret","en_attente"].includes(r.live_state)&&(!live||r.position>live.position));
 const closed=state==="clos"||state==="archive";
 const stage=closed?-1:!rows.length?0:next?3:-1;
 const suffix="?edition="+encodeURIComponent(id);
 const steps=[
 ["writing","Studio","Saisir les séquences. Elles sont validées dès leur enregistrement.","/production/conducteurs/"+id],
 ["timeline","Production","Consulter le déroulé et les affectations.","/production/edition"+suffix],
 ["presenter","Présentation","Lire les textes et suivre le chronomètre.","/production/presentateur"+suffix],
 ["regie","Régie",live?"Préparer la suite puis donner le top suivant.":"Cliquer sur « Lancer le conducteur ».","/production/regie"+suffix]
 ] as const;
 return <section aria-label="Parcours de lancement" className="rounded-2xl border border-slate-200 bg-white p-4 text-slate-900">
 <h2 className="text-lg font-bold" style={{color:"#102946"}}>Parcours de lancement</h2>
 <p className="my-2 break-words text-sm font-semibold" role="status" style={{color:"#164d86"}}>{closed?"Édition clôturée":!rows.length?"Ajoutez les séquences dans le studio.":!next?live?"Dernière séquence à l’antenne":"Déroulé terminé":(live?"À suivre · ":"Prochaine séquence · ")+next.title+" — "+(live?"Top suivant disponible":"Prête au lancement")}</p>
 <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{steps.map(([key,label,detail,path],i)=>{
 const allowed=canAccessProductionModule(role,roles,key==="regie"?"presenter":key,denied);
 return <li key={key} className="rounded-xl border p-3 text-sm" style={{background:stage===i?"#e5f2ff":"#f6f9fc",borderColor:stage===i?"#3982cf":"#dae4ef",color:"#183456"}}>
 <b>{i+1}. {label}</b><p className="my-1">{detail}</p>
 {mode===key?<strong>Vous êtes ici</strong>:allowed?<Link style={{color:"#0754aa",background:"transparent",padding:0,textDecoration:"underline"}} href={path}>Ouvrir {label} →</Link>:<span>Accès réservé</span>}
 </li>})}</ol>
 <p className="mt-3 text-sm" style={{color:"#425873"}}>{control?"Le lancement et les tops se pilotent en régie.":"Seule une personne habilitée peut donner le top en régie."} Ouvrir un espace ne déclenche pas le direct.</p>
 </section>
}