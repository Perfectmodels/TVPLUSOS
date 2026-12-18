"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import styles from "./participation.module.css";
export default function Participation({params}:{params:{token:string}}){
 const [edition,setEdition]=useState<{name:string;date:string}|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[success,setSuccess]=useState(false),[consent,setConsent]=useState(false),[name,setName]=useState(""),[recipient,setRecipient]=useState(""),[body,setBody]=useState(""),[firstName,setFirstName]=useState(""),[age,setAge]=useState(""),[sex,setSex]=useState(""),[whatsapp,setWhatsapp]=useState(""),[website,setWebsite]=useState("");
 const endpoint="/api/participation/"+encodeURIComponent(params.token);
 useEffect(()=>{const controller=new AbortController();fetch(endpoint,{cache:"no-store",signal:controller.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);setEdition(d)}).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Lien indisponible.")}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[endpoint]);
 const attempt=useRef<{payload:string;requestId:string}|null>(null);
 const [receipt,setReceipt]=useState("");
 async function submit(e:FormEvent){
  e.preventDefault();if(busy)return;
  setBusy(true);setError("");
  try{
   const fields={name,recipient,body,website,signup:consent?{firstName,age,sex,whatsapp,consent:true}:null};
   const payload=JSON.stringify(fields);
   if(attempt.current?.payload!==payload)attempt.current={payload,requestId:crypto.randomUUID()};
   const post=JSON.stringify({...fields,requestId:attempt.current.requestId});
   for(let n=0;n<2;n++){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    try{
     const r=await fetch(endpoint,{method:"POST",cache:"no-store",keepalive:true,signal:controller.signal,headers:{"Content-Type":"application/json"},body:post});
     const d=await r.json();
     if(!r.ok&&r.status<500){setError(d.error||"Envoi refusé.");return}
     if(!r.ok||!d.success||(body.trim()&&!d.receipt))throw Error();
     setReceipt(d.receipt||"");attempt.current=null;setSuccess(true);
     setName("");setRecipient("");setBody("");setFirstName("");setAge("");setSex("");setWhatsapp("");setConsent(false);return;
    }catch{if(n===1)throw Error()}finally{clearTimeout(timer)}
   }
  }catch{setError("Réception non confirmée. Votre texte est conservé. Réessayez ici.")}
  finally{setBusy(false)}
 }
 return <div className={styles.page}>
 <div className={styles.container}>
  <header className={styles.header}>
   <div className={styles.brand}><img src="/logo-tvplus.png" alt="" width={65} height={48}/><span>TV+ Afrique</span></div>
   <p className={styles.eyebrow}>Participation des téléspectateurs</p>
   <h1>{edition?.name??"Participez à votre émission"}</h1>
   {edition&&<p className={styles.date}>{new Date(edition.date+"T12:00:00Z").toLocaleDateString("fr-FR",{dateStyle:"long",timeZone:"Africa/Libreville"})}</p>}
  </header>
  <section className={styles.content}>
   {loading?<p role="status">Chargement de l’émission…</p>:!edition?<div role="alert" className={styles.error}><h2>Participation indisponible</h2><p>{error||"Lien indisponible."}</p></div>:success?<div role="status" className={styles.success}><h2>Merci pour votre participation !</h2><p>{receipt?"Message reçu par "+edition.name+" · Référence "+receipt.slice(0,8).toUpperCase():"Inscription WhatsApp enregistrée. Aucun message envoyé."}</p><button type="button" className={styles.submit} onClick={()=>setSuccess(false)}>Envoyer un autre message</button></div>:<form className={styles.form} onSubmit={submit}>
    <div className={styles.intro}><h2>Votre avis nous intéresse</h2><p>Posez une question au présentateur ou aux invités de l’émission. Vous pouvez rester anonyme.</p></div>
    <label className={styles.label}>Votre nom <span>Facultatif</span><input maxLength={120} autoComplete="name" placeholder="Ex. Marie" value={name} onChange={e=>setName(e.target.value)}/></label>
    <label className={styles.label}>Destinataire <span>Facultatif</span><input maxLength={120} placeholder="Présentateur, invité…" value={recipient} onChange={e=>setRecipient(e.target.value)}/></label>
    <label className={styles.label}>Votre question ou message<textarea rows={5} maxLength={1000} placeholder="Écrivez votre message ici…" value={body} onChange={e=>setBody(e.target.value)}/><small className={styles.count}>{body.length}/1 000 caractères</small></label>
    <p className={styles.note}>Votre message sera transmis à l’équipe de cette émission. Vous pouvez aussi vous inscrire aux actualités sans envoyer de message.</p>
    <section className={styles.subscription}>
     <h2>Recevez les actualités de TV+ Afrique</h2>
     <p>Inscription WhatsApp facultative.</p>
     <label className={styles.consent}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>J’accepte que TV+ Afrique utilise mes informations pour m’envoyer ses actualités sur WhatsApp. Je peux retirer mon consentement auprès de TV+ Afrique.</span></label>
     {consent&&<div className={styles.signup}>
       <label className={styles.label}>Prénom<input required maxLength={80} autoComplete="given-name" placeholder="Votre prénom" value={firstName} onChange={e=>setFirstName(e.target.value)}/></label>
       <label className={styles.label}>Âge (18 ans minimum)<input required type="number" inputMode="numeric" min={18} max={120} placeholder="Votre âge" value={age} onChange={e=>setAge(e.target.value)}/></label>
       <label className={styles.label}>Sexe <span>Facultatif</span><select value={sex} onChange={e=>setSex(e.target.value)}><option value="">Sélectionner…</option><option value="femme">Femme</option><option value="homme">Homme</option><option value="autre">Autre</option></select></label>
       <label className={styles.label}>Numéro WhatsApp<input required type="tel" autoComplete="tel" placeholder="+241…" value={whatsapp} onChange={e=>setWhatsapp(e.target.value)}/></label>
     </div>}
    </section>
    <div aria-hidden="true" className={styles.trap}><input tabIndex={-1} autoComplete="off" value={website} onChange={e=>setWebsite(e.target.value)}/></div>
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    <button type="submit" disabled={busy||(!body.trim()&&!consent)} className={styles.submit}>{busy?"Envoi en cours…":body.trim()?"Envoyer mon message":"M’inscrire aux actualités"}</button>
    {!body.trim()&&!consent&&<p className={styles.note}>Écrivez un message ou cochez l’inscription WhatsApp pour continuer.</p>}
   </form>}
  </section>
  <footer className={styles.footer}>TV+ Afrique · Espace de participation du public</footer>
 </div>
 </div>
}
