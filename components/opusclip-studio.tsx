"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";

type Project = { id:string; external_project_id:string|null; title:string; source_url:string; status:string; error_note:string; created_at:string };
type Post = { id:string; project_id:string; clip_id:string; platform:string; title:string; mode:string; status:string; publish_at:string|null; external_schedule_id:string|null; created_at:string };
type Account = {postAccountId:string;subAccountId:string|null;platform:string;name:string};
type Clip = {id:string;clipId:string;title:string;previewUrl:string|null;exportUrl:string|null;description:string;durationSeconds:number|null};
type Template = {id:string;name:string};
type Overview = {configured:boolean;storageReady?:boolean;canCreate:boolean;canPublish:boolean;projects:Project[];posts:Post[]};

const input = "w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";
const button = "rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40";
const statusLabel: Record<string,string> = {
  processing:"En traitement",submitting:"Transmission en cours",uncertain:"À vérifier",
  submitted:"Envoyée à OpusClip",scheduled:"Programmée chez OpusClip",cancelled:"Annulée",
  failed:"Échec",
};
const presentDate=(date:string|null)=>date?new Date(date).toLocaleString("fr-FR"):"—";
function isObject(v:unknown):v is Record<string,unknown>{return typeof v==="object"&&v!==null&&!Array.isArray(v);}
function getError(e:unknown){return e instanceof Error?e.message:"Une erreur est survenue.";}

export function OpusClipStudio(){
  const [overview,setOverview]=useState<Overview|null>(null);
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [templates,setTemplates]=useState<Template[]>([]);
  const [clips,setClips]=useState<Clip[]>([]);
  const [selectedProject,setSelectedProject]=useState("");
  const [selectedClip,setSelectedClip]=useState("");
  const [selectedAccount,setSelectedAccount]=useState("");
  const [sourceUrl,setSourceUrl]=useState("");
  const [sourceTitle,setSourceTitle]=useState("");
  const [aspect,setAspect]=useState("portrait");
  const [duration,setDuration]=useState(60);
  const [templateId,setTemplateId]=useState("");
  const [confirmCost,setConfirmCost]=useState(false);
  const [postTitle,setPostTitle]=useState("");
  const [description,setDescription]=useState("");
  const [publishAt,setPublishAt]=useState("");
  const [confirmPublish,setConfirmPublish]=useState(false);
  const [loading,setLoading]=useState(true);
  const [working,setWorking]=useState(false);
  const [clipsLoading,setClipsLoading]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const loadOverview=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const result=await authenticatedRequest("/api/digital/opusclip?resource=overview");
      if (!isObject(result)) throw new Error("Réponse inattendue du serveur.");
      const state=result as unknown as Overview;
      setOverview(state);
      if (state.configured && state.storageReady!==false){
        const results=await Promise.allSettled([
          authenticatedRequest("/api/digital/opusclip?resource=accounts"),
          authenticatedRequest("/api/digital/opusclip?resource=templates"),
        ]);
        if (results[0].status==="fulfilled"&&isObject(results[0].value)&&Array.isArray(results[0].value.accounts)) setAccounts(results[0].value.accounts as Account[]);
        if (results[1].status==="fulfilled"&&isObject(results[1].value)&&Array.isArray(results[1].value.templates)) setTemplates(results[1].value.templates as Template[]);
        if (results[0].status==="rejected") setError("Impossible de récupérer les comptes sociaux OpusClip : "+getError(results[0].reason));
      }
    }catch(e){setError(getError(e));}
    finally{setLoading(false);}
  },[]);

  useEffect(()=>{void loadOverview();},[loadOverview]);

  const fetchClips=useCallback(async(id:string)=>{
    if(!id){setClips([]);return;}
    setClipsLoading(true);setError("");
    try{
      const response=await authenticatedRequest("/api/digital/opusclip?resource=clips&projectId="+encodeURIComponent(id));
      if(!isObject(response)||!Array.isArray(response.clips))throw new Error("Réponse d'extraits invalide.");
      setClips(response.clips as Clip[]);
    }catch(e){setError(getError(e));setClips([]);}
    finally{setClipsLoading(false);}
  },[]);

  const clip=useMemo(()=>clips.find(item=>item.clipId===selectedClip),[clips,selectedClip]);
  const account=useMemo(()=>accounts.find(item=>JSON.stringify([item.postAccountId,item.subAccountId])===selectedAccount),[accounts,selectedAccount]);
  const postsByProject=useMemo(()=>overview?.posts.filter(p=>p.project_id===selectedProject)??[],[overview,selectedProject]);

  const createProject=async(e:FormEvent)=>{
    e.preventDefault();setWorking(true);setError("");setNotice("");
    try{
      const result=await authenticatedRequest("/api/digital/opusclip",{
        method:"POST",body:JSON.stringify({action:"create",confirm:confirmCost,videoUrl:sourceUrl,title:sourceTitle,
          aspectRatio:aspect,maxSeconds:duration,...(templateId?{brandTemplateId:templateId}:{})}),
      });
      if(!isObject(result)||typeof result.projectId!=="string")throw new Error("Le projet n'a pas été enregistré.");
      setNotice("Projet vidéo transmis à OpusClip. Rafraîchis les extraits lorsque le traitement est terminé.");
      setSelectedProject(result.projectId);setSelectedClip("");setClips([]);setConfirmCost(false);
      await loadOverview();
    }catch(err){setError(getError(err));}
    finally{setWorking(false);}
  };

  const dispatch=async(mode:"publish"|"schedule")=>{
    if(!selectedProject||!clip||!account)return;
    const verb=mode==="publish"?"publier immédiatement":"programmer";
    if(!window.confirm("Confirmer : "+verb+" cet extrait sur "+account.name+" ("+account.platform+") ? Cette action sera envoyée à OpusClip."))return;
    setWorking(true);setError("");setNotice("");
    try{
      const result=await authenticatedRequest("/api/digital/opusclip",{
        method:"POST",body:JSON.stringify({action:mode,confirm:confirmPublish,requestKey:crypto.randomUUID(),
          projectId:selectedProject,clipId:clip.clipId,postAccountId:account.postAccountId,subAccountId:account.subAccountId,
          title:postTitle,description,...(mode==="schedule"?{publishAt:new Date(publishAt).toISOString()}:{})}),
      });
      if(!isObject(result))throw new Error("Réponse de publication invalide.");
      setNotice(mode==="schedule"?"Programmation envoyée à OpusClip.":"Publication transmise à OpusClip. Le succès final sur le réseau reste à confirmer.");
      setConfirmPublish(false);
      await loadOverview();
    }catch(e){setError(getError(e));}
    finally{setWorking(false);}
  };

  const cancel=async(post:Post)=>{
    if(!window.confirm("Annuler cette programmation sur OpusClip ?"))return;
    setWorking(true);setError("");setNotice("");
    try{
      await authenticatedRequest("/api/digital/opusclip",{
        method:"POST",body:JSON.stringify({action:"cancel",postId:post.id,confirm:true}),
      });
      setNotice("Annulation confirmée par OpusClip.");await loadOverview();
    }catch(e){setError(getError(e));}
    finally{setWorking(false);}
  };

  const canUse=Boolean(overview?.configured&&overview.storageReady!==false);
  return <>
    <PageHeader eyebrow="TV+A Digital · OpusClip" title="OpusClip Studio"
      description="Générez des extraits depuis une vidéo, prévisualisez-les, puis programmez leur diffusion sur vos comptes sociaux autorisés."/>
    <div className="space-y-6 p-5 sm:p-8">
      {(error||notice)&&<div role={error?"alert":"status"} className={"rounded-xl border px-4 py-3 text-sm "+(error?"border-red-200 bg-red-50 text-red-800":"border-emerald-200 bg-emerald-50 text-emerald-800")}>{error||notice}</div>}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-navy">État de la connexion</h2>
            <p className="mt-1 text-sm text-slate-600">{loading?"Vérification…":!overview?.configured?"Clé API non configurée. Aucune publication n'est possible.":overview.storageReady===false?"Migration SQL 0026 à appliquer.":"Clé API détectée côté serveur (connexion réelle à vérifier)."}</p>
          </div>
          <button type="button" onClick={()=>void loadOverview()} disabled={loading||working} className={button}>Actualiser</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Connectez d&apos;abord vos comptes sociaux dans OpusClip. Les identifiants privés ne sont jamais exposés au navigateur.</p>
        <a href="https://clip.opus.pro/" target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-blue-700 underline">Ouvrir OpusClip</a>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-navy">1. Générer des extraits vidéo</h2>
        <p className="mt-1 text-sm text-slate-500">La génération peut consommer des crédits OpusClip. Seules les vidéos dont vous possédez les droits doivent être envoyées.</p>
        <form onSubmit={e=>void createProject(e)} className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm font-medium text-navy md:col-span-2">URL HTTPS de la vidéo
            <input required type="url" value={sourceUrl} onChange={e=>setSourceUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" className={input} disabled={!canUse}/>
          </label>
          <label className="space-y-1 text-sm font-medium text-navy md:col-span-2">Titre du projet
            <input required maxLength={200} value={sourceTitle} onChange={e=>setSourceTitle(e.target.value)} className={input} disabled={!canUse}/>
          </label>
          <label className="space-y-1 text-sm font-medium text-navy">Format
            <select value={aspect} onChange={e=>setAspect(e.target.value)} className={input} disabled={!canUse}>
              <option value="portrait">Vertical (9:16)</option><option value="landscape">Horizontal (16:9)</option><option value="square">Carré (1:1)</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-navy">Durée maximale des clips
            <select value={duration} onChange={e=>setDuration(Number(e.target.value))} className={input} disabled={!canUse}>
              <option value={30}>30 secondes</option><option value={60}>60 secondes</option><option value={90}>90 secondes</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-navy md:col-span-2">Modèle graphique (facultatif)
            <select value={templateId} onChange={e=>setTemplateId(e.target.value)} className={input} disabled={!canUse}>
              <option value="">Modèle par défaut du compte OpusClip</option>
              {templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-700 md:col-span-2">
            <input type="checkbox" checked={confirmCost} onChange={e=>setConfirmCost(e.target.checked)} disabled={!canUse} className="mt-1"/>
            <span>Je confirme disposer des droits sur la vidéo et autorise la génération payante éventuelle.</span>
          </label>
          <div className="md:col-span-2">
            <button disabled={!canUse||!overview?.canCreate||!confirmCost||working} type="submit" className={button}>{working?"En cours…":"Créer le projet OpusClip"}</button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-navy">2. Choisir un extrait</h2>
        <label className="mt-3 block space-y-1 text-sm font-medium text-navy">Projet
          <select value={selectedProject} onChange={e=>{setSelectedProject(e.target.value);setSelectedClip("");setClips([]);}} className={input} disabled={!canUse}>
            <option value="">Sélectionner un projet</option>
            {(overview?.projects??[]).map(p=><option key={p.id} value={p.id}>{p.title} · {statusLabel[p.status]??p.status}</option>)}
          </select>
        </label>
        <button type="button" onClick={()=>void fetchClips(selectedProject)} disabled={!canUse||!selectedProject||clipsLoading} className="mt-3 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy disabled:opacity-40">
          {clipsLoading?"Chargement…":"Rafraîchir les extraits"}
        </button>
        {selectedProject&&clips.length===0&&<p className="mt-3 text-sm text-slate-500">Aucun extrait chargé. OpusClip peut encore traiter la vidéo.</p>}
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {clips.map(c=><label key={c.id} className={"rounded-xl border p-3 "+(selectedClip===c.clipId?"border-blue-500 bg-blue-50":"border-slate-200")}>
            <div className="flex items-center gap-2"><input type="radio" name="opusclip-clip" checked={selectedClip===c.clipId}
              onChange={()=>{setSelectedClip(c.clipId);setPostTitle(c.title);setDescription(c.description);setConfirmPublish(false);}}/>
              <span className="font-semibold text-sm text-navy">{c.title}</span></div>
            {c.previewUrl&&<video controls preload="none" src={c.previewUrl} className="mt-2 w-full rounded-lg bg-slate-900" />}
            <p className="mt-2 text-xs text-slate-600">{c.durationSeconds!==null?c.durationSeconds+" sec · ":""}{c.clipId}</p>
            {c.exportUrl&&<a href={c.exportUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-blue-700 underline">Voir le fichier exportable</a>}
          </label>)}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-navy">3. Validation et diffusion</h2>
        <p className="mt-1 text-sm text-slate-500">Seuls les responsables éditoriaux autorisés peuvent transmettre une publication. Une confirmation humaine est toujours requise.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm font-medium text-navy md:col-span-2">Compte social OpusClip
            <select value={selectedAccount} onChange={e=>setSelectedAccount(e.target.value)} disabled={!canUse||!overview?.canPublish} className={input}>
              <option value="">Sélectionner un compte connecté</option>
              {accounts.map(a=><option key={a.postAccountId+(a.subAccountId??"")} value={JSON.stringify([a.postAccountId,a.subAccountId])}>{a.platform} · {a.name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-navy md:col-span-2">Titre
            <input value={postTitle} maxLength={200} onChange={e=>setPostTitle(e.target.value)} className={input} disabled={!canUse||!overview?.canPublish}/>
          </label>
          <label className="space-y-1 text-sm font-medium text-navy md:col-span-2">Description
            <textarea value={description} maxLength={2200} rows={4} onChange={e=>setDescription(e.target.value)} className={input} disabled={!canUse||!overview?.canPublish}/>
          </label>
          <label className="space-y-1 text-sm font-medium text-navy md:col-span-2">Programmation (heure locale)
            <input type="datetime-local" value={publishAt} onChange={e=>setPublishAt(e.target.value)} className={input} disabled={!canUse||!overview?.canPublish}/>
          </label>
        </div>
        <label className="mt-4 flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={confirmPublish} onChange={e=>setConfirmPublish(e.target.checked)} disabled={!canUse||!overview?.canPublish} className="mt-1"/>
          <span>J&apos;ai vérifié l&apos;extrait, les droits, la rédaction et la destination, et j&apos;approuve cette diffusion publique.</span>
        </label>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" disabled={!canUse||!overview?.canPublish||!selectedProject||!clip||!account||!postTitle.trim()||!confirmPublish||working}
            onClick={()=>void dispatch("publish")} className={button}>Publier maintenant</button>
          <button type="button" disabled={!canUse||!overview?.canPublish||!selectedProject||!clip||!account||!postTitle.trim()||!confirmPublish||!publishAt||working}
            onClick={()=>void dispatch("schedule")} className={button}>Programmer</button>
        </div>
        {!overview?.canPublish&&<p className="mt-3 text-xs text-amber-700">La publication exige les droits de validation éditoriale.</p>}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-bold text-navy">Historique de transmission</h2>
        <p className="mt-1 text-xs text-slate-500">« Envoyée à OpusClip » ne signifie pas nécessairement publiée sur le réseau. Consultez OpusClip pour l&apos;état final.</p>
        {postsByProject.length===0?<p className="mt-4 text-sm text-slate-500">Sélectionnez un projet pour consulter ses publications.</p>:
          <div className="mt-3 divide-y divide-slate-100">
            {postsByProject.map(post=><div key={post.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="text-sm font-semibold text-navy">{post.title}</p>
                <p className="text-xs text-slate-600">{post.platform} · {statusLabel[post.status]??post.status} · {presentDate(post.publish_at??post.created_at)}</p></div>
              {post.status==="scheduled"&&post.external_schedule_id&&overview?.canPublish&&<button type="button" disabled={working} onClick={()=>void cancel(post)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-40">Annuler la programmation</button>}
            </div>)}
          </div>}
      </section>
    </div>
  </>;
}
