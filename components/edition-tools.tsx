"use client";
import {useState} from "react";
import {supabase} from "@/lib/supabase";
import {EditionVersions} from "./edition-versions";
import {EditionPolls} from "./edition-polls";
export function ConductorDownload({id}:{id:string}){
 const [downloading,setDownloading]=useState(false),[error,setError]=useState("");
 const endpoint="/api/production/conductors/"+encodeURIComponent(id);
 async function download(){if(downloading)return;setDownloading(true);setError("");try{const s=await supabase?.auth.getSession();if(!s?.data.session)throw Error("Reconnectez-vous.");const r=await fetch(endpoint+"/pdf",{headers:{Authorization:"Bearer "+s.data.session.access_token},cache:"no-store"});if(!r.ok)throw Error("Export indisponible.");const blob=await r.blob();if(blob.type!=="application/pdf")throw Error("PDF invalide.");const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="conducteur-"+id+".pdf";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setError(e instanceof Error?e.message:"Export impossible.")}finally{setDownloading(false)}}
 return <><button type="button" title="Télécharger la dernière version enregistrée" className="aos-chip" disabled={downloading} onClick={()=>void download()}>{downloading?"Export…":"Exporter PDF"}</button>{error&&<span role="alert" className="text-xs text-red-700">{error}</span>}</>
}

export function EditionTools({id,canManage=false,showPolls=true}:{id:string;canManage?:boolean;showPolls?:boolean}){
 return <>{canManage&&<>{showPolls&&<EditionPolls id={id}/>}<EditionVersions id={id}/></>}{showPolls&&<ConductorDownload id={id}/>}<button type="button" className="aos-chip" onClick={()=>window.dispatchEvent(new CustomEvent("aos:communication",{detail:{id}}))}>Discussion de l’édition</button></>
}
