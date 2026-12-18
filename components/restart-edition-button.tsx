"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {authenticatedRequest} from "@/lib/api-client";
import {confirmAction} from "@/components/action-confirmation";
export function RestartEditionButton({id,disabled=false,onRestart,className=""}:{id:string;disabled?:boolean;onRestart?:()=>void|Promise<void>;className?:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");const running=useRef(false),router=useRouter();
 async function restart(stop=false){
  if(disabled||running.current)return;
  running.current=true;setBusy(true);setError("");
  const path="/api/production/conductors/"+encodeURIComponent(id)+"/restart";
  try{
   const state=await authenticatedRequest(path,{feedback:false}) as {name:string;eventId:string|null};
   if(!await confirmAction(stop?"Arrêter "+state.name+" et remettre toutes les séquences à zéro ? Les textes, les messages et l’historique seront conservés.":"Relancer "+state.name+" depuis la première séquence ?\nLes chronomètres et états de passage seront remis à zéro. Les textes, messages du public et l’historique seront conservés. Le premier top sera donné immédiatement."))return;
   const r=await authenticatedRequest(path,{method:"POST",body:JSON.stringify({confirm:true,action:stop?"stop":"restart",eventId:state.eventId})}) as {subjectId:string;stopped?:boolean};
   if(stop?r.stopped!==true:typeof r.subjectId!=="string")throw Error("Action non confirmée.");
   if(onRestart)await onRestart();else if(stop)window.location.reload();else router.push("/production/regie?edition="+encodeURIComponent(id));
  }catch(e){setError(e instanceof Error?e.message:"Action non confirmée.")}
  finally{running.current=false;setBusy(false)}
 }
 return <div className="flex min-w-0 flex-wrap gap-2"><button type="button" disabled={busy||disabled} onClick={()=>void restart(true)} className="rounded-xl bg-red-700 px-4 py-2 font-bold text-white disabled:opacity-50">■ Stop · remise à zéro</button><button type="button" className={className||"rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-50"} disabled={busy||disabled} onClick={()=>void restart()}>{busy?"En cours…":"↻ Relancer depuis le début"}</button>{error&&<p role="alert" className="mt-1 text-sm font-medium text-red-700">{error}</p>}</div>
}
