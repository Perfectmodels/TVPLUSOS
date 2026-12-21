"use client";
import {useEffect,useState} from "react";
import {NotificationCenter} from "@/components/notification-center";
import {authenticatedRequest} from "@/lib/api-client";
import {supabase} from "@/lib/supabase";
import {useTeamStore} from "@/lib/store";
import {ROLE_BY_KEY} from "@/lib/roles";
import {validAccountPassword,ACCOUNT_PASSWORD_HINT} from "@/lib/account-password";

type Profile={nom:string;matricule:string;id?:string;arrivee?:string;depart?:string};
export default function Account(){
 const [p,set]=useState<Profile|null>(null),[busy,wait]=useState(false),[notice,say]=useState("");
 const roles=useTeamStore(s=>s.roleMetiers);
 async function load(){set(await authenticatedRequest("/api/account/profile") as Profile)}
 useEffect(()=>{void load().catch(()=>say("Fiche indisponible."))},[]);
 async function stamp(){
  if(!p?.id||busy)return;
  wait(true);say("");
  try{
   const r=await authenticatedRequest("/api/admin/pointages",{method:"POST",body:JSON.stringify({memberId:p.id,action:p.arrivee?"depart":"arrivee"})}) as {pointage:Profile};
   set({...p,arrivee:r.pointage.arrivee,depart:r.pointage.depart});say("Pointage enregistré.");
  }catch(e){say(e instanceof Error?e.message:"Pointage impossible.")}finally{wait(false)}
 }
 return <div className="craft split reverse"><div className="stack">
 <section className="mesh stack"><div className="row"><span className="avatar">{p?.nom?.split(/\s+/).slice(0,2).map(x=>x[0]).join("")}</span><div><h1>{p?.nom||"Mon compte"}</h1><p>{roles.map(r=>ROLE_BY_KEY[r].label).join(" · ")} · {p?.matricule}</p></div></div>
 <div className="row"><span>{!p?.id?"Fiche non liée":p.depart?"Départ enregistré":p.arrivee?"Présent":"Arrivée à pointer"}</span><time>Arrivée {p?.arrivee?.slice(0,5)||"—"}</time><time>Départ {p?.depart?.slice(0,5)||"—"}</time></div>
 {p?.id&&!p.depart&&<button className="cta" disabled={busy} onClick={stamp}>Enregistrer mon {p.arrivee?"départ":"arrivée"}</button>}</section>
 {notice&&<p className="sheet" role="status">{notice}</p>}
 <form className="sheet stack" onSubmit={async e=>{
 e.preventDefault();if(!supabase||busy)return;
 const form=e.currentTarget,d=new FormData(form),password=String(d.get("new"));
 if(!validAccountPassword(password))return say(ACCOUNT_PASSWORD_HINT);
 if(password===d.get("old"))return say("Choisissez un mot de passe différent.");
 wait(true);say("");
 try{const {error}=await supabase.auth.updateUser({password,current_password:String(d.get("old"))});
 if(error)throw error;form.reset();say("Mot de passe mis à jour.")}
 catch{say("Modification refusée. Vérifiez le mot de passe actuel et le nouveau mot de passe.")}finally{wait(false)}
 }}>
 <h2>Sécurité du compte</h2>
 <label>Mot de passe actuel<input required type="password" name="old" autoComplete="current-password"/></label>
 <label>Nouveau mot de passe<input required type="password" minLength={12} name="new" autoComplete="new-password"/></label>
 <small>12 caractères minimum · 72 octets maximum</small>
 <div className="row"><button type="button" onClick={async()=>{if(supabase&&!(await supabase.auth.signOut()).error)location.replace("/login");else say("Déconnexion impossible.")}}>Déconnexion</button><button className="cta" disabled={busy}>Mettre à jour</button></div></form>
 </div><NotificationCenter inline/></div>
}
