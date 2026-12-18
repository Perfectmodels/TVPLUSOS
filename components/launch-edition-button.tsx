"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {authenticatedRequest} from "@/lib/api-client";
import {useDashboardViewPermissions} from "@/components/dashboard-role-context";
import {RestartEditionButton} from "./restart-edition-button";
import {canControlLive} from "@/lib/production";
export function LaunchEditionButton({id,state,disabled=false,live=false,className=""}:{id:string;state:string;disabled?:boolean;live?:boolean;className?:string}){
 const router=useRouter(),{appRole:role,roles,denied}=useDashboardViewPermissions();
 const [busy,setBusy]=useState(false),[error,setError]=useState("");const running=useRef(false);
 if(!canControlLive(role,roles)||role!=="admin"&&(denied.includes("timeline")||denied.includes("presenter"))||state==="archive")return null;
 async function launch(){
  if(running.current||disabled)return;running.current=true;setBusy(true);setError("");
  try{if(live){router.push("/production/regie?edition="+encodeURIComponent(id));return}const r=await authenticatedRequest("/api/production/conductors/"+encodeURIComponent(id)+"/start",{method:"POST"}) as {subjectId:string;alreadyLive:boolean};if(typeof r.subjectId!=="string")throw Error("Lancement non confirmé.");router.push("/production/regie?edition="+encodeURIComponent(id));}
  catch(e){setError(e instanceof Error?e.message:"Lancement non confirmé.");}
  finally{running.current=false;setBusy(false);}
 }
 return <div className="min-w-0 space-y-2">{state!=="clos"&&<button type="button" className={className||"rounded-xl bg-red-600 px-5 py-3 text-base font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"} disabled={disabled||busy} onClick={()=>void launch()}>{busy?"Lancement…":live?"Voir le direct":state==="transfere_antenne"?"Reprendre le direct":"Lancer l’émission"}</button>}{(live||state==="transfere_antenne"||state==="clos"&&(role==="admin"||roles.some(r=>["directeur_information","redacteur_en_chef","chef_edition"].includes(r))))&&<RestartEditionButton id={id} disabled={disabled||busy}/>}{error&&<p className="max-w-xs text-sm text-red-700" role="alert">{error}</p>}</div>
}