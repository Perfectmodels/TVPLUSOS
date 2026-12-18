"use client";
import {useEffect,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import {ATTENDANCE_LABELS,conferenceJournalistCandidates,type ConferenceJournalist} from "@/lib/conference-journalists";
import css from "./conference-proposals.module.css";
type Person={id:string;nom:string;attendance:string};
type Proposal={proposer_name?:string;id:string;title:string;proposal_angle:string;proposal_examples:string;proposed_by:string;proposed_at:string;decision_status:"a_arbitrer"|"validee"|"idee";decision_at:string|null;stage:string;version:number};
type Draft={journalistId:string;title:string;angle:string;examples:string};
const blank:Draft={journalistId:"",title:"",angle:"",examples:""};
const stamp=(s:string)=>new Intl.DateTimeFormat("fr-FR",{timeZone:"Africa/Libreville",dateStyle:"short",timeStyle:"short"}).format(new Date(s));
const labels={a_arbitrer:"À arbitrer",validee:"Validée",idee:"Idée conservée"};
export function ConferenceProposals({id,status,participants,users,manager,userId}:{id:string;status:string;participants:Person[];users:ConferenceJournalist[];manager:boolean;userId:string|null}){
 const [rows,setRows]=useState<Proposal[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [form,setForm]=useState<Draft>(blank),[draftReady,setDraftReady]=useState(false),[localStatus,setLocalStatus]=useState(""),[selected,setSelected]=useState(""),[filter,setFilter]=useState("all"),[aiBusy,setAiBusy]=useState(false),[suggestion,setSuggestion]=useState<{angle:string;examples:string}|null>(null);
 const path="/api/editorial/conferences/"+encodeURIComponent(id)+"/propositions";
 const storageKey=userId?"tvplus-conference-draft:"+userId+":"+id:null;
 const [enrolled,setEnrolled]=useState<string[]>([]);
 const roster=[...participants,...enrolled.filter(id=>!participants.some(p=>p.id===id)).map(id=>({id,nom:"",attendance:"invite"}))];
 const candidates=conferenceJournalistCandidates(users,roster,manager,userId);
 const canPropose=["ouverte","en_cours"].includes(status)&&candidates.length>0;
 const chosen=rows.find(r=>r.id===selected);
 const journalist=manager?form.journalistId:userId;
 const selectedJournalist=candidates.find(p=>p.id===journalist);
 const visible=rows.filter(r=>filter==="all"||r.decision_status===filter);
 const hasDraft=!!(form.title||form.angle||form.examples||form.journalistId);
 useEffect(()=>{setDraftReady(false);setForm(blank);setSuggestion(null);if(!storageKey)return;try{const stored=JSON.parse(sessionStorage.getItem(storageKey)||"null");if(stored&&typeof stored.title==="string"&&typeof stored.angle==="string"&&typeof stored.examples==="string"&&typeof stored.journalistId==="string")setForm({journalistId:stored.journalistId,title:stored.title.slice(0,200),angle:stored.angle.slice(0,2000),examples:stored.examples.slice(0,4000)});setLocalStatus("Brouillon récupérable dans cet onglet.");}catch{setLocalStatus("Sauvegarde locale indisponible.");}setDraftReady(true);},[storageKey]);
 useEffect(()=>{if(!storageKey||!draftReady)return;try{if(hasDraft)sessionStorage.setItem(storageKey,JSON.stringify(form));else sessionStorage.removeItem(storageKey);setLocalStatus(hasDraft?"Brouillon sauvegardé dans cet onglet.":"");}catch{setLocalStatus("Sauvegarde locale indisponible.");}},[form,storageKey,draftReady,hasDraft]);
 const load=async()=>{setBusy(true);setError("");try{const res=await authenticatedRequest(path) as {proposals:Proposal[]};setRows(res.proposals);setLoaded(true);}catch(e){setError(e instanceof Error?e.message:"Chargement impossible.");}finally{setBusy(false);}};
 const save=async(method:string,body:object)=>{setBusy(true);setError("");setNotice("");try{const result=await authenticatedRequest(path,{method,body:JSON.stringify(body)}) as {proposal:Proposal};const p=result.proposal;setRows(old=>old.some(r=>r.id===p.id)?old.map(r=>r.id===p.id?{...r,...p}:r):[...old,p]);setSelected(p.id);setFilter("all");if(method==="POST"){setEnrolled(old=>Array.from(new Set([...old,p.proposed_by])));setForm(old=>({...blank,journalistId:old.journalistId}));setSuggestion(null);setNotice("Proposition soumise à l’arbitrage.");}else setNotice("Décision enregistrée.");}catch(e){setError(e instanceof Error?e.message:"Enregistrement impossible.");}finally{setBusy(false);}};
 async function generate(){if(aiBusy||busy||!canPropose||!journalist||!selectedJournalist||!form.title.trim())return;setAiBusy(true);setError("");setSuggestion(null);try{const r=await authenticatedRequest(path,{method:"POST",timeoutMs:40000,feedback:false,body:JSON.stringify({...form,journalistId:journalist,action:"suggest"})}) as {suggestion:{angle:string;examples:string}};if(!r.suggestion?.angle||!r.suggestion?.examples)throw Error("Proposition IA incomplète.");setSuggestion(r.suggestion);}catch(e){setError(e instanceof Error?e.message:"Assistant indisponible.");}finally{setAiBusy(false);}}
 const locked=busy||aiBusy;
 return <details className={css.shell} open={["ouverte","en_cours"].includes(status)||undefined} onToggle={e=>{if(e.currentTarget.open&&!loaded&&!busy)void load();}}>
 <summary>Conducteur de rédaction · Propositions et arbitrage</summary>
 <div className={css.workspace}>
  <header className={css.top}><div><small>Conférence de rédaction</small><h3>Des idées aux reportages</h3><p>Présence → Proposition → Arbitrage → Affectation</p></div><button type="button" className={css.secondary} disabled={locked} onClick={()=>void load()}>Actualiser</button></header>
  {error&&<p role="alert" className={css.error}>{error}</p>}{notice&&<p role="status" className={css.notice}>{notice}</p>}
  <div className={css.metrics}>{([["À arbitrer","a_arbitrer"],["Validées","validee"],["Idées conservées","idee"]] as const).map(([label,key])=><div key={key}><span>{label}</span><strong>{loaded?rows.filter(r=>r.decision_status===key).length:"—"}</strong></div>)}</div>
  <div className={css.grid}>
   <section className={css.panel}><h4>Propositions du jour et soumissions anticipées</h4><label className={css.label}>Afficher<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Toutes les propositions</option><option value="a_arbitrer">À arbitrer</option><option value="validee">Validées</option><option value="idee">Idées conservées</option></select></label>
    <div className={css.list}>{loaded&&!visible.length&&<p>Aucune proposition.</p>}{!loaded&&<p>{busy?"Chargement…":"Actualisez pour charger les propositions."}</p>}{visible.map(r=><button type="button" key={r.id} aria-pressed={r.id===selected} className={css.item} onClick={()=>setSelected(r.id)}><small>{participants.find(p=>p.id===r.proposed_by)?.nom??r.proposer_name??"Journaliste"}</small><b>{r.title}</b><span>{labels[r.decision_status]}</span></button>)}</div>
   </section>
   <section className={css.panel}><h4>Nouvelle proposition</h4>
    {canPropose?<form className={css.form} onSubmit={e=>{e.preventDefault();if(journalist&&selectedJournalist)void save("POST",{...form,journalistId:journalist});}}>
    {manager&&<><label className={css.label}>Journaliste / JRI <span className={css.muted}>{candidates.length} profils éligibles</span><select required disabled={locked} value={form.journalistId} onChange={e=>{setSuggestion(null);setForm(f=>({...f,journalistId:e.target.value}))}}><option value="">Sélectionner un journaliste</option>{candidates.map(p=><option key={p.id} value={p.id}>{p.nom} — {ATTENDANCE_LABELS[p.attendance]??p.attendance}</option>)}</select></label>{selectedJournalist&&selectedJournalist.attendance!=="present"&&<p className={css.muted} role="status">Saisie au nom du JRI. Son statut de présence ne sera pas modifié.</p>}</>}
    <label className={css.label}>Titre du sujet<input required disabled={locked} maxLength={200} value={form.title} onChange={e=>{setSuggestion(null);setForm(f=>({...f,title:e.target.value}))}} placeholder="Sujet à proposer"/></label>
    <div className={css.ai}><b>Assistant IA éditorial</b><p>Propose un angle et des pistes à vérifier, sans valider le sujet.</p><button type="button" className={css.secondary} disabled={locked||!journalist||!selectedJournalist||!form.title.trim()} onClick={()=>void generate()}>{aiBusy?"Génération…":"Proposer un angle et des pistes"}</button>
    {suggestion&&<div className={css.suggestion}><b>Proposition IA à relire</b><p>{suggestion.angle}</p><p>{suggestion.examples}</p><button type="button" className={css.secondary} onClick={()=>{setForm(f=>({...f,...suggestion}));setSuggestion(null)}}>Utiliser cette proposition</button><button type="button" className={css.secondary} onClick={()=>setSuggestion(null)}>Écarter</button></div>}</div>
    <label className={css.label}>Angle du reportage<textarea rows={4} disabled={locked} maxLength={2000} value={form.angle} onChange={e=>setForm(f=>({...f,angle:e.target.value}))}/></label>
    <label className={css.label}>Éléments à vérifier / exemples<textarea rows={5} disabled={locked} maxLength={4000} value={form.examples} onChange={e=>setForm(f=>({...f,examples:e.target.value}))}/></label>
    <p role="status" className={css.draft}>{localStatus||"Votre brouillon sera sauvegardé automatiquement dans cet onglet."} Il n’est transmis qu’après soumission.</p>
    <button type="submit" className={css.primary} disabled={locked||!loaded||!journalist||!form.title.trim()||!selectedJournalist}>Soumettre la proposition</button>
    </form>:<p className={css.muted}>{["ouverte","en_cours"].includes(status)?(manager?"Aucun compte JRI ou correspondant éligible n’est disponible.":"Votre présence doit être pointée par la rédaction pour proposer pendant la conférence."):"Les nouvelles propositions nécessitent une conférence ouverte."}</p>}
   </section>
   <section className={css.panel}><h4>Arbitrage et affectation</h4>{chosen?<div className={css.decision}><span className={css.state}>{labels[chosen.decision_status]}</span><h5>{chosen.title}</h5><p className={css.muted}>{participants.find(p=>p.id===chosen.proposed_by)?.nom??chosen.proposer_name??"Journaliste"} · {stamp(chosen.proposed_at)}</p>{chosen.proposal_angle&&<><b>Angle</b><p>{chosen.proposal_angle}</p></>}{chosen.proposal_examples&&<><b>Éléments à vérifier</b><p>{chosen.proposal_examples}</p></>}{chosen.decision_at&&<p className={css.muted}>Décision : {stamp(chosen.decision_at)}</p>}
    {manager&&chosen.stage==="propose"&&["ouverte","en_cours","cloturee"].includes(status)&&<div className={css.commands}><button type="button" className={css.primary} disabled={locked} onClick={()=>void save("PATCH",{id:chosen.id,version:chosen.version,action:"validate"})}>Valider et affecter</button>{chosen.decision_status!=="idee"?<button type="button" className={css.secondary} disabled={locked} onClick={()=>void save("PATCH",{id:chosen.id,version:chosen.version,action:"idea"})}>Conserver comme idée</button>:<button type="button" className={css.secondary} disabled={locked} onClick={()=>void save("PATCH",{id:chosen.id,version:chosen.version,action:"reopen"})}>Réexaminer</button>}</div>}</div>:<p className={css.muted}>Sélectionnez une proposition à gauche pour consulter son angle et prendre une décision.</p>}</section>
  </div>
 </div></details>;
}
