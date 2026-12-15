"use client";
import {useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import type {Person} from "./speaker-directory";
export function SpeakerPicker({value,onChange}:{value:string;onChange:(v:string)=>void}){
 const [people,set]=useState<Person[]>([]);
 const [state,status]=useState("idle");
 async function load(){
  status("loading");
  try{const data=await authenticatedRequest("/api/production/speakers?names=1") as {people:Person[]};set(data.people);status("open");}
  catch{status("error")}
 }
 if(state!=="open")return <button type="button" className="aos-chip" disabled={state==="loading"} onClick={()=>void load()}>{state==="error"?"Réessayer le répertoire":state==="loading"?"Chargement…":"+ Choisir dans le répertoire"}</button>;
 const names=value.split(",").map(x=>x.trim()).filter(Boolean);
 return <select aria-label="Ajouter un intervenant de la liste" className="w-full rounded-lg border p-2" value="" onChange={e=>{const person=people.find(p=>p.id===e.target.value);if(person&&!names.includes(person.name))onChange([...names,person.name].join(", "))}}>
 <option value="">Ajouter un intervenant · {people.length} fiches</option>
 {people.map(p=><option key={p.id} value={p.id} disabled={names.includes(p.name)||[...names,p.name].join(", ").length>500}>{p.name}{p.occupation?" · "+p.occupation:""}</option>)}</select>
}