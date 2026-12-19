import {useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";

export function SequenceGuests({value,onChange}:{value:string;onChange:(names:string)=>void}) {
  const [people,setPeople]=useState<{id:string;name:string}[]>([]);
  const [status,setStatus]=useState("Répertoire");
  const names=value.split(",").map(s=>s.trim()).filter(Boolean);
  async function load(){
    setStatus("Chargement…");
    try {
      const data=await authenticatedRequest("/api/production/sequence-directory") as {speakers:typeof people};
      setPeople(data.speakers);
      setStatus(data.speakers.length?"Répertoire":"Répertoire vide");
    } catch {setStatus("Réessayer")}
  }
  return <div className="min-w-0 space-y-2 text-sm md:col-span-2">
    <label className="block font-semibold text-navy">Invités et intervenants (facultatif)
      <input className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 font-normal" placeholder="Noms séparés par des virgules" maxLength={500} value={value}
        onChange={e=>onChange(e.target.value)}/>
    </label>
    {people.length ? <select className="max-w-full rounded-lg border bg-white p-2 text-navy" aria-label="Ajouter depuis le répertoire" value="" disabled={names.length>=10}
      onChange={e=>{if(e.target.value)onChange([...names,e.target.value].join(", "))}}>
      <option value="">Ajouter depuis le répertoire</option>
      {people.map(p=>{const name=p.name.replaceAll(","," ").trim();return <option key={p.id} value={name} disabled={names.includes(name)||name.length>120||[...names,name].join(", ").length>500}>{p.name}</option>})}
    </select> : <button type="button" className="aos-chip" disabled={status==="Chargement…"} onClick={load}>{status}</button>}
    <p className="text-xs text-slate-600">10 noms maximum · Inscription au conducteur sans réservation.</p>
  </div>
}
