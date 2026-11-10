"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authenticatedRequest } from "@/lib/api-client";
import { useTeamStore } from "@/lib/store";
import { canManageEditorial } from "@/lib/editorial";
import { slugify } from "@/lib/cms";
import { articleBody, articleWordCount, cmsArticleToHtml, previewDocument, safeArticleUrl, type ArticleBlock } from "@/lib/cms-article-html";

type Category = { id: string; label: string };
type Version = { id: string; version: number; status: string; created_at: string; change_note: string };
type CmsArticle = {
  id: string; content_type: string; title: string; slug: string; excerpt: string;
  body: ArticleBlock[]; category_id: string | null; status: string; is_featured: boolean;
  byline?: string; source_url?: string; cover_image_url?: string;
  featured_media_id: string | null; featured_media?: { url: string } | null;
  seo_title: string; seo_description: string; seo_keywords: string[];
  version: number;
};
const inputClass="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100";
const boxClass="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";
const labelClass="block space-y-1.5 text-xs font-semibold text-slate-700";
const buttonClass="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-navy hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const STATUSES:Record<string,string>={brouillon:"Brouillon",en_redaction:"En rédaction",a_valider:"À valider",validee:"Validée",programmee:"Programmée",publiee:"Publiée",refusee:"À reprendre",archivee:"Archivée"};
const isObj=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const errMessage=(v:unknown)=>v instanceof Error?v.message:"Impossible d’effectuer l’opération.";

export function CmsArticleEditor({ articleId }: { articleId?: string }) {
  const router=useRouter();
  const role=useTeamStore(s=>s.appRole);
  const roleMetiers=useTeamStore(s=>s.roleMetiers);
  const isApprover=canManageEditorial(role,roleMetiers);
  const contentRef=useRef<HTMLTextAreaElement>(null);
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [id,setId]=useState(articleId??"");
  const [title,setTitle]=useState("");
  const [slug,setSlug]=useState("");
  const [slugEdited,setSlugEdited]=useState(false);
  const [excerpt,setExcerpt]=useState("");
  const [html,setHtml]=useState("");
  const [categoryId,setCategoryId]=useState("");
  const [categories,setCategories]=useState<Category[]>([]);
  const [byline,setByline]=useState("Rédaction TV+ Afrique");
  const [coverUrl,setCoverUrl]=useState("");
  const [coverMediaId,setCoverMediaId]=useState<string|null>(null);
  const [sourceUrl,setSourceUrl]=useState("");
  const [featured,setFeatured]=useState(false);
  const [seoTitle,setSeoTitle]=useState("");
  const [seoDesc,setSeoDesc]=useState("");
  const [keywords,setKeywords]=useState("");
  const [status,setStatus]=useState("brouillon");
  const [version,setVersion]=useState(1);
  const [versions,setVersions]=useState<Version[]>([]);
  const [showPreview,setShowPreview]=useState(true);
  const [showCard,setShowCard]=useState(true);

  const load=useCallback(async()=>{
    setReady(false);setError("");
    try {
      const [cats,article]=await Promise.all([
        authenticatedRequest("/api/cms/categories"),
        articleId?authenticatedRequest("/api/cms/contents/"+encodeURIComponent(articleId)):Promise.resolve(null),
      ]);
      if (!isObj(cats)||!Array.isArray(cats.categories)) throw new Error("La liste des rubriques est indisponible.");
      setCategories(cats.categories as Category[]);
      if(articleId){
        if(!isObj(article)||!isObj(article.content))throw new Error("Article introuvable.");
        const doc=article.content as CmsArticle;
        if(doc.content_type!==undefined && doc.content_type!=="article")throw new Error("Ce contenu n'est pas un article.");
        setId(doc.id);setTitle(doc.title);setSlug(doc.slug);setSlugEdited(Boolean(doc.slug));
        setExcerpt(doc.excerpt);setHtml(cmsArticleToHtml(Array.isArray(doc.body)?doc.body:[]));
        setCategoryId(doc.category_id??"");setStatus(doc.status);setFeatured(Boolean(doc.is_featured));
        setByline(doc.byline||"Rédaction TV+ Afrique");
        setSourceUrl(doc.source_url||"");setCoverUrl(doc.cover_image_url||doc.featured_media?.url||"");
        setCoverMediaId(doc.featured_media_id??null);
        setSeoTitle(doc.seo_title||"");setSeoDesc(doc.seo_description||"");
        setKeywords(Array.isArray(doc.seo_keywords)?doc.seo_keywords.join(", "):"");
        setVersion(doc.version);
        setVersions(Array.isArray(article.versions)?article.versions as Version[]:[]);
      }
      setDirty(false);
    }catch(e){setError(errMessage(e));}
    finally{setReady(true);}
  },[articleId]);
  useEffect(()=>{void load();},[load]);
  useEffect(()=>{
    if(!dirty)return;
    const confirmLeave=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",confirmLeave);
    return()=>window.removeEventListener("beforeunload",confirmLeave);
  },[dirty]);

  const mark=()=>{setDirty(true);setNotice("");};
  const onTitle=(next:string)=>{setTitle(next);if(!slugEdited)setSlug(slugify(next));mark();};
  const insert=(before:string,after="")=>{
    const el=contentRef.current;if(!el)return;
    const first=el.selectionStart,last=el.selectionEnd,selection=html.slice(first,last);
    setHtml(html.slice(0,first)+before+selection+after+html.slice(last));mark();
    requestAnimationFrame(()=>{el.focus();el.setSelectionRange(first+before.length,first+before.length+selection.length);});
  };
  const uploadCover=async(event:ChangeEvent<HTMLInputElement>)=>{
    const file=event.target.files?.[0];if(!file)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024){
      setError("Image JPEG, PNG ou WebP de 8 Mo maximum.");event.target.value="";return;
    }
    setUploading(true);setError("");
    try {
      const data=new FormData();data.append("image",file);
      const response=await authenticatedRequest("/api/cms/media/upload",{method:"POST",body:data});
      if(!isObj(response)||!isObj(response.media)||typeof response.media.url!=="string"||typeof response.media.id!=="string")
        throw new Error("Envoi incomplet : aucune couverture enregistrée.");
      setCoverUrl(response.media.url);setCoverMediaId(response.media.id);mark();
      setNotice("Couverture ajoutée à la médiathèque. Enregistrez l’article pour l’associer.");
    }catch(e){setError(errMessage(e));}
    finally{setUploading(false);event.target.value="";}
  };
  const save=async(e?:FormEvent)=>{
    e?.preventDefault();if(!title.trim()||!slug.trim()){setError("Le titre et l’URL sont obligatoires.");return;}
    setBusy(true);setError("");setNotice("");
    try {
      const source=safeArticleUrl(sourceUrl),cover=safeArticleUrl(coverUrl);
      const payload={
        title:title.trim(),slug:slugify(slug),excerpt:excerpt.trim(),
        body:articleBody(html),categoryId:categoryId||null,
        byline:byline.trim()||"Rédaction TV+ Afrique",sourceUrl:source,coverImageUrl:cover,
        featuredMediaId:coverMediaId,seoTitle:seoTitle.trim(),seoDescription:seoDesc.trim(),
        seoKeywords:keywords.split(",").map(x=>x.trim()).filter(Boolean).slice(0,20),isFeatured:featured,
        ...(id?{changeNote:"Modification depuis l’éditeur TV+ Afrique",expectedVersion:version}:{contentType:"article"}),
      };
      const result=await authenticatedRequest(id?"/api/cms/contents/"+encodeURIComponent(id):"/api/cms/contents",{
        method:id?"PATCH":"POST",body:JSON.stringify(payload),
      });
      if(!isObj(result)||!isObj(result.content)||typeof result.content.id!=="string")throw new Error("Le serveur n’a pas confirmé l’enregistrement.");
      const next=result.content as unknown as CmsArticle;
      setVersion(next.version);setId(next.id);setStatus(next.status);setDirty(false);
      setNotice("Article enregistré dans TV+A OS.");
      if(!id)router.replace("/cms/articles/"+encodeURIComponent(next.id));
    }catch(e){setError(errMessage(e));}
    finally{setBusy(false);}
  };
  const statusAction=async(target:string)=>{
    if(dirty){setError("Enregistrez vos modifications avant de changer le statut.");return;}
    if(!id)return;
    setBusy(true);setError("");setNotice("");
    try{
      const response=await authenticatedRequest("/api/cms/contents/"+encodeURIComponent(id),{
        method:"PATCH",body:JSON.stringify({status:target,expectedVersion:version,changeNote:"Changement de statut depuis l’éditeur"}),
      });
      if(!isObj(response)||!isObj(response.content))throw new Error("Changement de statut non confirmé.");
      const next=response.content as CmsArticle;setStatus(next.status);setVersion(next.version);
      setNotice("Statut mis à jour : "+(STATUSES[next.status]||next.status)+".");
    }catch(e){setError(errMessage(e));}
    finally{setBusy(false);}
  };
  const words=articleWordCount(html),reading=Math.max(1,Math.ceil(words/220));
  const possibleAction=status==="brouillon"||status==="en_redaction"?"a_valider":
    status==="refusee"?"brouillon":status==="a_valider"&&isApprover?"validee":
    status==="validee"&&isApprover?"publiee":null;
  const actionLabel:Record<string,string>={a_valider:"Soumettre à validation",brouillon:"Reprendre le brouillon",validee:"Valider l’article",publiee:"Marquer comme publié"};

  return <div className="min-w-0 bg-slate-50 pb-12">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 md:px-8">
      <div className="min-w-0">
        <Link href="/cms" className="text-xs font-semibold text-blue-700 hover:underline">← Tous les contenus</Link>
        <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700">CMS / ARTICLES</p>
        <h1 className="mt-1 break-words text-xl font-black text-navy sm:text-3xl">{id?"Modifier l’article":"Nouvel article"}</h1>
        <p className="mt-1 hidden text-sm text-slate-500 sm:block">Éditeur TV+ Afrique · Contenu headless, couverture, rédaction et validation.</p>
      </div>
      <div className="flex items-center gap-2">
        {dirty&&<span className="text-xs text-amber-700">Non enregistré</span>}
        <button type="button" disabled={busy||!ready} onClick={()=>void load()} className={buttonClass} aria-label="Recharger les données de l’article">Actualiser</button>
      </div>
    </div>
    <div className="mx-auto max-w-[1500px] space-y-5 px-4 py-5 md:px-8">
      {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {notice&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
      {!ready?<p role="status" className="rounded-xl bg-white p-6 text-sm text-slate-500">Chargement du CMS…</p>:
      <form id="tvplus-article-editor" onSubmit={e=>void save(e)} className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(290px,365px)]">
        <div className="min-w-0 space-y-5">
          <section className={boxClass+" space-y-4"} aria-label="Informations de l’article">
            <label className={labelClass}>Titre de l’article
              <input value={title} required minLength={5} maxLength={220} onChange={e=>onTitle(e.target.value)} className={inputClass+" text-xl font-black"} placeholder="Titre de l’article" />
              <span className={"block text-xs "+(title.length>180?"text-amber-700":"text-slate-500")}>{title.length}/220 caractères</span>
            </label>
            <label className={labelClass}>Slug / URL
              <input value={slug} maxLength={200} onChange={e=>{setSlug(slugify(e.target.value));setSlugEdited(true);mark();}} className={inputClass} placeholder="mon-article" />
              <span className="block break-all text-xs font-normal text-slate-500">Lien headless : /{slug||slugify(title)||"slug-de-l-article"}</span>
            </label>
            <label className={labelClass}>Extrait
              <textarea rows={3} maxLength={500} value={excerpt} onChange={e=>{setExcerpt(e.target.value);mark();}} className={inputClass} placeholder="Résumé visible dans les cartes et les moteurs de recherche"/>
              <span className="block text-xs font-normal text-slate-500">{excerpt.length}/500 caractères · idéal SEO : 140–180</span>
            </label>
          </section>

          <section className={boxClass} aria-label="Corps de l’article">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="font-bold text-navy">Contenu</h2>
                <p className="text-xs text-slate-500">{words} mots · environ {reading} min de lecture</p></div>
              <div className="flex flex-wrap gap-1" role="toolbar" aria-label="Mise en forme HTML">
                {([
                  ["H2","<h2>","</h2>"],["H3","<h3>","</h3>"],["Paragraphe","<p>","</p>"],
                  ["Citation","<blockquote>","</blockquote>"],["Gras","<strong>","</strong>"],
                  ["Lien",'<a href="https://" target="_blank" rel="noopener noreferrer">',"</a>"],
                ] as const).map(([name,before,after])=><button key={name} type="button" onClick={()=>insert(before,after)} className="min-h-9 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100">{name}</button>)}
              </div>
            </div>
            <textarea ref={contentRef} value={html} onChange={e=>{setHtml(e.target.value);mark();}} rows={20} className={inputClass+" min-h-[360px] font-mono text-[13px] leading-7"} placeholder="Rédigez le corps de l’article. Le HTML simple est accepté." />
            <p className="mt-2 text-xs text-slate-500">Mise en forme identique à l’éditeur TV+ Afrique. Les balises sont conservées dans le document headless.</p>
            <div className="mt-4 border-t border-slate-100 pt-4">
              <button type="button" onClick={()=>setShowPreview(v=>!v)} className={buttonClass} aria-expanded={showPreview}>{showPreview?"Masquer l’aperçu":"Afficher l’aperçu"}</button>
              {showPreview&&<iframe title="Aperçu isolé du corps de l’article" sandbox="" srcDoc={previewDocument(html)} className="mt-3 h-[320px] w-full rounded-lg border border-slate-200 bg-white" />}
            </div>
          </section>

          <details className={boxClass}>
            <summary className="cursor-pointer text-sm font-bold text-navy">SEO avancé et métadonnées</summary>
            <div className="mt-4 space-y-4">
              <label className={labelClass}>Titre SEO
                <input maxLength={200} value={seoTitle} onChange={e=>{setSeoTitle(e.target.value);mark();}} className={inputClass} />
              </label>
              <label className={labelClass}>Description SEO
                <textarea rows={2} maxLength={300} value={seoDesc} onChange={e=>{setSeoDesc(e.target.value);mark();}} className={inputClass} />
              </label>
              <label className={labelClass}>Mots-clés (séparés par des virgules)
                <input value={keywords} onChange={e=>{setKeywords(e.target.value);mark();}} className={inputClass} />
              </label>
            </div>
          </details>
          {id&&versions.length>0&&<details className={boxClass}>
            <summary className="cursor-pointer text-sm font-bold text-navy">Historique des versions ({versions.length})</summary>
            <ol className="mt-3 space-y-2">{versions.map(v=><li key={v.id} className="flex flex-wrap justify-between gap-2 text-xs text-slate-600"><span>v{v.version} · {STATUSES[v.status]||v.status} · {v.change_note}</span><span>{new Date(v.created_at).toLocaleString("fr-FR")}</span></li>)}</ol>
          </details>}
        </div>

        <aside className="min-w-0 space-y-5 xl:sticky xl:top-6" aria-label="Options de publication">
          <section className={boxClass+" space-y-4"}>
            <div className="flex items-center justify-between gap-2"><h2 className="font-bold text-navy">Publication</h2><button type="button" onClick={()=>setShowCard(v=>!v)} aria-expanded={showCard} className={buttonClass}>Carte</button></div>
            <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700" role="status">Statut : {STATUSES[status]||status}</div>
            <label className={labelClass}>Rubrique
              <select value={categoryId} onChange={e=>{setCategoryId(e.target.value);mark();}} className={inputClass}>
                <option value="">Actualité générale</option>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
            <label className={labelClass}>Auteur
              <input value={byline} maxLength={200} onChange={e=>{setByline(e.target.value);mark();}} className={inputClass} />
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <input type="checkbox" checked={featured} onChange={e=>{setFeatured(e.target.checked);mark();}} /> Mettre en avant
            </label>
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <button type="submit" disabled={busy||uploading||title.trim().length<5} className="flex min-h-11 w-full items-center justify-center rounded-lg bg-amber-400 px-4 py-2 text-sm font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40">
                {busy?"Enregistrement…":id?"Enregistrer les modifications":"Enregistrer le brouillon"}
              </button>
              {id&&possibleAction&&<button type="button" disabled={busy||dirty} onClick={()=>void statusAction(possibleAction)} className={buttonClass+" w-full"}>{actionLabel[possibleAction]}</button>}
              {dirty&&<p className="text-xs text-amber-700">Enregistrez le brouillon avant de changer son statut.</p>}
            </div>
            <p className="text-xs leading-5 text-slate-500">Les validations et la publication suivent les autorisations éditoriales de TV+A OS. Aucun envoi vers le site public n’est automatique.</p>
          </section>
          <section className={boxClass+" space-y-4"}>
            <h2 className="font-bold text-navy">Couverture</h2>
            <label className={labelClass}>URL de l’image
              <input type="url" value={coverUrl} onChange={e=>{setCoverUrl(e.target.value);setCoverMediaId(null);mark();}} className={inputClass} placeholder="https://..." />
            </label>
            <label className={labelClass}>Ou téléverser une image
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>void uploadCover(e)} disabled={uploading||busy} className="block w-full rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-700" />
              <span className="block text-xs font-normal text-slate-500">{uploading?"Téléversement en cours…":"JPEG, PNG, WebP · 8 Mo maximum"}</span>
            </label>
            <div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-slate-100">
              {coverUrl?<img src={coverUrl} alt="Aperçu de la couverture" className="h-full w-full object-cover" />:<span className="text-xs text-slate-500">Aperçu 16:9</span>}
            </div>
            <p className="text-xs leading-5 text-slate-500">Recommandé : 1600 × 900 px. Minimum : 1200 × 675 px. Le cadrage éditorial reste en 16:9.</p>
            <label className={labelClass}>Source / lien d’origine
              <input type="url" value={sourceUrl} onChange={e=>{setSourceUrl(e.target.value);mark();}} className={inputClass} placeholder="https://..." />
            </label>
          </section>
          {showCard&&<section className="overflow-hidden rounded-xl border-t-4 border-emerald-700 bg-[#101010] p-5 text-white" aria-label="Aperçu de carte">
            {coverUrl&&<img src={coverUrl} alt="" className="mb-4 aspect-video w-full rounded object-cover" />}
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-amber-300">{categories.find(c=>c.id===categoryId)?.label||"ACTUALITÉ"}</p>
            <h2 className="mt-2 break-words text-2xl font-black leading-tight">{title||"Titre de l’article"}</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">{excerpt||"L’extrait apparaîtra ici."}</p>
            <p className="mt-3 break-all text-xs text-slate-500">/{slug||slugify(title)}</p>
          </section>}
          {id&&<p className="text-xs text-slate-400">Article {id.slice(0,8)} · version {version}</p>}
        </aside>
      </form>}
    </div>
  </div>;
}
