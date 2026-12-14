"use client";
import Link from "next/link";
import { useEffect,useState,useRef } from "react";
import { WATCH_FEEDS,type WatchArticle,type WatchFeed } from "@/lib/watch-feeds";
import { authenticatedRequest } from "@/lib/api-client";
type Draft={title:string;socialTitle:string;excerpt:string;paragraphs:{heading:string;text:string}[];keywords:string[];category:string;issues:string[]};
const input="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm";
const btn="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
function plain(s:string){return new DOMParser().parseFromString(s,"text/html").body.textContent?.trim()??"";}
async function readFeed(f:WatchFeed,signal:AbortSignal):Promise<WatchArticle[]>{
 const relay=process.env.NEXT_PUBLIC_RSS_RELAY_URL;
 const url=relay?relay+"?feed="+encodeURIComponent(f.id):f.url;
 const res=await fetch(url,{signal,credentials:"omit",cache:"no-store"});
 if(!res.ok)throw Error("Flux indisponible");
 const xml=await res.text();
 if(xml.length>1500000)throw Error("Flux trop volumineux");
 const doc=new DOMParser().parseFromString(xml,"application/xml");
 if(doc.querySelector("parsererror"))throw Error("Flux XML invalide");
 return Array.from(doc.querySelectorAll("item,entry")).slice(0,25).flatMap((n,i)=>{
 const title=plain(n.querySelector("title")?.textContent??"");
 const l=n.querySelector("link");const link=l?.getAttribute("href")||l?.textContent?.trim()||"";
 if(!title||!/^https?:\/\//i.test(link))return [];
 const content=Array.from(n.children).find(c=>c.localName==="encoded")?.textContent;
 return [{id:f.id+"-"+i+"-"+link,title,summary:plain(content||n.querySelector("description,summary,content")?.textContent||"").slice(0,6500),source:f.name,region:f.region,link,date:n.querySelector("pubDate,published,updated")?.textContent||Array.from(n.children).find(c=>c.localName==="date")?.textContent||""}];
 });
}
export function LiveEditorialWatch(){
 const [articles,setArticles]=useState<WatchArticle[]>([]),[failed,setFailed]=useState<string[]>([]),[region,setRegion]=useState("Gabon"),[query,setQuery]=useState(""),[loading,setLoading]=useState(false),[loaded,setLoaded]=useState(false),[page,setPage]=useState(1),[selected,setSelected]=useState<WatchArticle|null>(null),[draft,setDraft]=useState<Draft|null>(null),[notes,setNotes]=useState(""),[angle,setAngle]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 async function load(){
 controller.current?.abort();const c=new AbortController();controller.current=c;setLoading(true);setFailed([]);
 const rows:WatchArticle[]=[];const failures:string[]=[];
 for(let i=0;i<WATCH_FEEDS.length;i+=4){
 await Promise.all(WATCH_FEEDS.slice(i,i+4).map(async f=>{const t=new AbortController();const abort=()=>t.abort();c.signal.addEventListener("abort",abort,{once:true});const timer=setTimeout(abort,10000);
 try{const r=await readFeed(f,t.signal);if(!r.length)failures.push(f.name);rows.push(...r);}catch{failures.push(f.name);}finally{clearTimeout(timer);c.signal.removeEventListener("abort",abort);}}));
 if(c.signal.aborted)return;
 }
 const map=new Map(rows.map(r=>[r.link.replace(/\/$/,""),r]));
 setArticles([...map.values()].sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0)));setFailed(failures);setLoaded(true);setLoading(false);setPage(1);
 }
 const visible=articles.filter(a=>a.region===region&&[a.title,a.source,a.summary].join(" ").toLowerCase().includes(query.toLowerCase()));
 async function remix(){if(!selected)return;setBusy(true);setError("");setNotice("");setDraft(null);
 try{const r=await authenticatedRequest("/api/editorial/remix",{method:"POST",body:JSON.stringify({...selected,notes,angle})}) as {draft:Draft};setDraft(r.draft);}
 catch(e){setError(e instanceof Error?e.message:"Remix impossible.");}finally{setBusy(false);}}
 async function save(){if(!draft||!selected)return;setBusy(true);setError("");try{
 const blocks=draft.paragraphs.flatMap(p=>[...(p.heading?[{type:"heading",content:p.heading,level:2}]:[]),{type:"paragraph",content:p.text}]);
 await authenticatedRequest("/api/cms/contents",{method:"POST",body:JSON.stringify({contentType:"article",title:draft.title,excerpt:draft.excerpt,seoTitle:draft.socialTitle,seoKeywords:draft.keywords,body:[...blocks,{type:"paragraph",content:"Source : "+selected.source+" — "+selected.link}]})});
 setNotice("Brouillon enregistré dans le CMS.");}catch(e){setError(e instanceof Error?e.message:"Enregistrement impossible.");}finally{setBusy(false);}}
 return <main className="space-y-5 p-5 sm:p-8">
 <header className="rounded-2xl bg-navy p-6 text-white"><small>TV+ Afrique · Rédaction</small><h1 className="text-3xl font-bold">Veille éditoriale</h1><p>Gabon en priorité, Afrique. Aucun import automatique.</p></header>
 <div className="flex flex-wrap gap-2"><button className={btn} disabled={loading} onClick={()=>void load()}>{loading?"Lecture des flux…":loaded?"Actualiser les flux":"Charger les actualités"}</button>{["Gabon","Afrique"].map(r=><button key={r} className="rounded-lg border px-4 py-2" aria-pressed={region===r} onClick={()=>{setRegion(r);setPage(1)}}>{r} · {articles.filter(a=>a.region===r).length}</button>)}<Link href="/cms" className="rounded-lg border p-2">Mes articles</Link></div>
 {!process.env.NEXT_PUBLIC_RSS_RELAY_URL&&<p className="rounded-lg bg-amber-50 p-3 text-sm">Lecture directe du navigateur. Si une source interdit les requêtes interdomaines, configurez le relais RSS indépendant ; aucun appel RSS ne passe par Vercel.</p>}
 {failed.length>0&&<details className="text-sm text-amber-800"><summary>{failed.length} source(s) indisponible(s)</summary>{failed.join(", ")}</details>}
 <input className={input} value={query} placeholder="Rechercher un sujet ou un média" onChange={e=>{setQuery(e.target.value);setPage(1)}}/>
 <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{visible.slice((page-1)*12,page*12).map(a=><article className="rounded-xl border bg-white p-4" key={a.id}><small>{a.source} · {a.region}{Number.isFinite(Date.parse(a.date))?" · "+new Date(a.date).toLocaleDateString("fr-FR"):""}</small><h2 className="my-2 font-bold text-navy">{a.title}</h2><p className="text-sm text-slate-600">{a.summary.slice(0,250)}</p><div className="mt-3 flex gap-3"><button className={btn} disabled={busy} onClick={()=>{setSelected(a);setDraft(null);setNotes("");setAngle("");setError("");setNotice("");}}>Remixer</button><a href={a.link} target="_blank" rel="noreferrer" className="text-sm underline">Source originale</a></div></article>)}</div>
 {loaded&&!loading&&!visible.length&&<p>Aucun sujet disponible dans cette sélection.</p>}
 <div className="flex gap-3"><button disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Précédent</button><span>Page {page}</span><button disabled={page*12>=visible.length} onClick={()=>setPage(p=>p+1)}>Suivant</button></div>
 <p className="text-xs text-slate-500">Sources identifiées. <a href="https://fr.allafrica.com" target="_blank" rel="noreferrer">AllAfrica</a> · consultation des titres avec attribution.</p>
 {selected&&<section className="space-y-3 rounded-xl border bg-white p-5"><h2 className="text-xl font-bold">Remixer · {selected.title}</h2><p className="text-sm">Source : {selected.source}. Vérifiez les faits avant publication.</p><label>Angle souhaité<input className={input} value={angle} onChange={e=>setAngle(e.target.value)}/></label><label>Notes factuelles complémentaires<textarea className={input} rows={4} value={notes} onChange={e=>setNotes(e.target.value)}/></label><button className={btn} disabled={busy} onClick={()=>void remix()}>{busy?"Traitement…":"Générer avec l’IA"}</button><button className="ml-3" disabled={busy} onClick={()=>setSelected(null)}>Fermer</button>
 {error&&<p role="alert" className="text-red-700">{error}</p>}{notice&&<p role="status" className="text-green-700">{notice}</p>}
 {draft&&<div className="space-y-3"><label>Titre article<input className={input} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label><label>Titre réseaux<input className={input} value={draft.socialTitle} onChange={e=>setDraft({...draft,socialTitle:e.target.value})}/></label><label>Chapeau · {draft.excerpt.trim().split(/\s+/).length} mots<textarea className={input} value={draft.excerpt} onChange={e=>setDraft({...draft,excerpt:e.target.value})}/></label>
 {draft.paragraphs.map((p,i)=><div key={i}><input aria-label="Intertitre" className={input} value={p.heading} onChange={e=>setDraft({...draft,paragraphs:draft.paragraphs.map((v,j)=>j===i?{...v,heading:e.target.value}:v)})}/><textarea aria-label="Paragraphe" className={input} rows={5} value={p.text} onChange={e=>setDraft({...draft,paragraphs:draft.paragraphs.map((v,j)=>j===i?{...v,text:e.target.value}:v)})}/></div>)}<p>Catégorie suggérée : {draft.category}</p><p>Mots-clés : {draft.keywords.join(", ")}</p><p>À vérifier : {draft.issues.join(" · ")||"Relire les sources."}</p><button className={btn} disabled={busy||!!notice||!draft.title.trim()||draft.excerpt.trim().split(/\s+/).length!==25} onClick={()=>void save()}>Enregistrer le brouillon</button></div>}
 </section>}
 </main>;
}
