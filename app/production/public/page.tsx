"use client";
import Link from "next/link";
import { useEffect,useState,useCallback } from "react";
import { authenticatedRequest } from "@/lib/api-client";
import { PageHeader } from "@/components/page-header";
type Data={editions:{id:string;name:string;air_date:string}[];alerts:{id:string;title:string;detail:string;severity:string}[];messages:{id:string;name:string;recipient:string;body:string;created_at:string}[];messagesUnavailable:boolean};
export default function AudiencePage(){
 const [data,setData]=useState<Data|null>(null),[edition,setEdition]=useState(""),[error,setError]=useState(""),[search,setSearch]=useState(""),[saved,setSaved]=useState<string[]>([]);
 const load=useCallback(async()=>{try{const d=await authenticatedRequest("/api/production/public?edition="+encodeURIComponent(edition)) as Data;setData(d);setError("");}catch(e){setError(e instanceof Error?e.message:"Chargement impossible.");}},[edition]);
 useEffect(()=>{const id=new URLSearchParams(window.location.search).get("edition");if(id)setEdition(id);},[]);
 useEffect(()=>{void load();},[load]);
 return <><PageHeader eyebrow="Antenne · TV+ Afrique" title="Messages du public et alertes info" description="Supervision native des éditions et des messages reçus." actions={<button className="aos-chip" onClick={()=>void load()}>Actualiser</button>}/><div className="space-y-4 p-5">
 {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
 {data&&<><div className="flex flex-wrap gap-3"><select className="rounded-lg border p-2" value={edition} onChange={e=>{setEdition(e.target.value);setSaved([]);}}><option value="">Toutes les éditions</option>{data.editions.map(e=><option key={e.id} value={e.id}>{e.air_date} · {e.name}</option>)}</select><Link className="aos-chip" href={"/production/conducteurs"+(edition?"?edition="+encodeURIComponent(edition):"")}>Conducteur</Link></div>
 <div className="grid gap-4 lg:grid-cols-2"><section className="rounded-xl border bg-white p-5"><h2 className="text-xl font-bold">Messages du public</h2>
 {data.messagesUnavailable?<p className="mt-3 text-amber-800">Le registre natif des messages doit être initialisé et les historiques importés. Aucun message fictif n’est affiché.</p>:<><input className="my-3 w-full rounded-lg border p-2" placeholder="Rechercher un message" value={search} onChange={e=>setSearch(e.target.value)}/><p>{saved.length} sélectionné(s)</p>{data.messages.filter(m=>[m.name,m.recipient,m.body].join(" ").toLowerCase().includes(search.toLowerCase())).map(m=><article key={m.id} className="my-3 rounded-lg border p-3"><b>{m.name||"Anonyme"}</b><p>{m.recipient}</p><p className="whitespace-pre-wrap">{m.body}</p><button className="aos-chip" onClick={()=>setSaved(s=>s.includes(m.id)?s.filter(x=>x!==m.id):[...s,m.id])}>{saved.includes(m.id)?"Retirer":"Sélectionner"}</button></article>)}{!data.messages.length&&<p>Aucun message enregistré.</p>}</>}
 </section><section className="rounded-xl border bg-white p-5"><h2 className="text-xl font-bold">Alertes info</h2>{data.alerts.map(a=><article key={a.id} className="my-3 rounded-lg border p-3"><b>{a.title}</b><p>{a.detail}</p><small>{a.severity}</small></article>)}{!data.alerts.length&&<p>Aucune alerte active.</p>}</section></div></>}
 </div></>;
}
