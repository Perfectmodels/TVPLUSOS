"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { canManageEditorial } from "@/lib/editorial";
import { CMS_BLOCK_TYPES, CMS_CONTENT_STATUSES, CMS_CONTENT_TYPES, CMS_TYPE_FIELDS, hasField, slugify, type CmsContentType } from "@/lib/cms";
import { useTeamStore } from "@/lib/store";
import { hasBusinessRole } from "@/lib/types";


type CmsBlock = { type: string; content: string; level?: number; items?: string[]; url?: string; alt?: string; caption?: string };

type CmsContent = {
  id: string; content_type: string; title: string; slug: string; excerpt: string; body?: CmsBlock[];
  status: string; author_id: string | null; editor_id: string | null; category_id: string | null;
  featured_media_id: string | null; seo_title: string; seo_description: string; seo_keywords?: string[];
  scheduled_at: string | null; published_at: string | null; version: number; is_featured: boolean;
  reading_time_minutes: number | null; created_at: string; updated_at: string; author_name?: string | null;
};

type CmsCategory = { id: string; key: string; label: string; description: string; parent_id: string | null };
type CmsVersion = { id: string; version: number; title: string; status: string; change_note: string; changed_by: string | null; created_at: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBlock(value: unknown): value is CmsBlock {
  return isRecord(value) && typeof value.type === "string" && typeof value.content === "string";
}

function isContent(value: unknown): value is CmsContent {
  return isRecord(value) && typeof value.id === "string" && typeof value.content_type === "string" &&
    typeof value.title === "string" && typeof value.slug === "string" && typeof value.excerpt === "string" &&
    (value.body === undefined || (Array.isArray(value.body) && value.body.every(isBlock))) && typeof value.status === "string" &&
    (typeof value.author_id === "string" || value.author_id === null) &&
    (value.editor_id === undefined || typeof value.editor_id === "string" || value.editor_id === null) &&
    (typeof value.category_id === "string" || value.category_id === null) &&
    (typeof value.featured_media_id === "string" || value.featured_media_id === null) &&
    typeof value.seo_title === "string" && typeof value.seo_description === "string" &&
    (value.seo_keywords === undefined || (Array.isArray(value.seo_keywords) && value.seo_keywords.every((k: unknown) => typeof k === "string"))) &&
    (typeof value.scheduled_at === "string" || value.scheduled_at === null) &&
    (typeof value.published_at === "string" || value.published_at === null) &&
    typeof value.version === "number" && typeof value.is_featured === "boolean" &&
    (typeof value.reading_time_minutes === "number" || value.reading_time_minutes === null) &&
    typeof value.created_at === "string" && typeof value.updated_at === "string";
}

function isVersion(value: unknown): value is CmsVersion {
  return isRecord(value) && typeof value.id === "string" && typeof value.version === "number" &&
    typeof value.title === "string" && typeof value.status === "string" && typeof value.change_note === "string" &&
    (typeof value.changed_by === "string" || value.changed_by === null) && typeof value.created_at === "string";
}

const label = (values: readonly { value: string; label: string }[], value: string) =>
  values.find((item) => item.value === value)?.label ?? value;

const statusStyle: Record<string, string> = {
  brouillon: "bg-slate-100 text-slate-700",
  en_redaction: "bg-blue-50 text-blue-700",
  a_valider: "bg-amber-50 text-amber-800",
  validee: "bg-emerald-50 text-emerald-700",
  programmee: "bg-indigo-50 text-indigo-700",
  publiee: "bg-green-50 text-green-700",
  refusee: "bg-red-50 text-red-700",
  archivee: "bg-slate-100 text-slate-500",
};

const fieldClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-800";
const labelClass = "space-y-1.5 text-sm font-semibold text-slate-700";

export function _blockToText(block: CmsBlock): string {
  if (block.type === "heading") return `## ${block.content}`;
  if (block.type === "quote") return `> ${block.content}`;
  if (block.type === "list") return (block.items ?? []).map((i) => `- ${i}`).join("\n");
  if (block.type === "divider") return "---";
  return block.content;
}

export function CmsWorkspace() {
  const appRole = useTeamStore((state) => state.appRole);
  const roleMetiers = useTeamStore((state) => state.roleMetiers);
  const canManage = canManageEditorial(appRole, roleMetiers);
  const canWrite = canManage || hasBusinessRole(roleMetiers, "journaliste") || hasBusinessRole(roleMetiers, "correspondant");

  const [contents, setContents] = useState<CmsContent[]>([]);
  const [categories, setCategories] = useState<CmsCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  // Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [contentType, setContentType] = useState("brief");
  const [interviewee, setInterviewee] = useState("");
  const [location, setLocation] = useState("");
  const [tags, setTags] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [blocks, setBlocks] = useState<CmsBlock[]>([{ type: "paragraph", content: "" }]);
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [seoKeywords, setSeoKeywords] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [changeNote, setChangeNote] = useState("");
  const [versions, setVersions] = useState<CmsVersion[]>([]);
  const [previewMode, setPreviewMode] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [contentsPayload, categoriesPayload] = await Promise.all([
        authenticatedRequest(`/api/cms/contents?status=${statusFilter === "all" ? "" : statusFilter}&type=${typeFilter === "all" ? "" : typeFilter}&q=${encodeURIComponent(search)}`),
        fetch("/api/cms/categories").then((r) => r.json()),
      ]);
      if (!isRecord(contentsPayload) || !Array.isArray(contentsPayload.contents) || !contentsPayload.contents.every(isContent)) throw new Error("Les contenus reçus sont invalides.");
      if (!isRecord(categoriesPayload) || !Array.isArray(categoriesPayload.categories)) throw new Error("Les catégories sont indisponibles.");
      setContents(contentsPayload.contents as CmsContent[]);
      setCategories(categoriesPayload.categories as CmsCategory[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger le CMS.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, typeFilter]);

  useEffect(() => { void load(); }, [load]);

  const loadVersions = async (contentId: string) => {
    try {
      const payload = await authenticatedRequest(`/api/cms/contents/${contentId}`);
      if (isRecord(payload) && Array.isArray(payload.versions)) setVersions(payload.versions.filter(isVersion));
    } catch { /* ignore */ }
  };

  const openNewEditor = () => {
    setEditingId(null);
    setTitle("");
    setSlug("");
    setExcerpt("");
    setContentType("brief");
    setCategoryId("");
    setBlocks([{ type: "paragraph", content: "" }]);
    setSeoTitle("");
    setSeoDescription("");
    setSeoKeywords("");
    setIsFeatured(false);
    setScheduledAt("");
    setChangeNote("");
    setInterviewee("");
    setLocation("");
    setTags("");
    setVersions([]);
    setPreviewMode(false);
    setEditorOpen(true);
    setError(null);
    setNotice(null);
  };

  const openEditor = async (item: CmsContent) => {
    setError(null);setNotice(null);
    try {
      const response = await authenticatedRequest(`/api/cms/contents/${item.id}`);
      if (!isRecord(response) || !isContent(response.content)) throw new Error("Impossible de récupérer le contenu complet.");
      const content = response.content as CmsContent;
      setEditingId(content.id);
      setTitle(content.title);
      setSlug(content.slug);
      setExcerpt(content.excerpt);
      setContentType(content.content_type);
      setCategoryId(content.category_id ?? "");
      setBlocks(content.body?.length ? content.body : [{ type: "paragraph", content: "" }]);
      setSeoTitle(content.seo_title);
      setSeoDescription(content.seo_description);
      setSeoKeywords((content.seo_keywords ?? []).join(", "));
      setIsFeatured(content.is_featured);
      setScheduledAt(content.scheduled_at ? content.scheduled_at.slice(0, 16) : "");
      setChangeNote("");
      setInterviewee("");setLocation("");setTags("");
      setPreviewMode(false);setEditorOpen(true);
      if (Array.isArray(response.versions)) setVersions(response.versions.filter(isVersion));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible d'ouvrir le document."); }
  };

  const saveContent = async (newStatus?: string) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const body = {
        title,
        slug: slug || slugify(title),
        excerpt,
        body: blocks.filter((b) => b.content.trim() || b.type === "divider"),
        categoryId: categoryId || null,
        seoTitle,
        seoDescription,
        seoKeywords: seoKeywords.split(",").map((k) => k.trim()).filter(Boolean),
        isFeatured,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        changeNote: changeNote || (editingId ? "Modification" : "Création"),
        interviewee: interviewee || null,
        location: location || null,
        tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
        ...(newStatus ? { status: newStatus } : {}),
      };
      if (editingId) {
        await authenticatedRequest(`/api/cms/contents/${editingId}`, { method: "PATCH", body: JSON.stringify(body) });
        setNotice("Le contenu a été mis à jour.");
      } else {
        await authenticatedRequest("/api/cms/contents", { method: "POST", body: JSON.stringify({ ...body, contentType }) });
        setNotice("Le contenu a été créé.");
      }
      setEditorOpen(false);
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Impossible d’enregistrer le contenu.");
    } finally {
      setSaving(false);
    }
  };

  const addBlock = (type: string) => {
    setBlocks((current) => [...current, { type, content: "" }]);
  };

  const updateBlock = (index: number, patch: Partial<CmsBlock>) => {
    setBlocks((current) => current.map((b, i) => i === index ? { ...b, ...patch } : b));
  };

  const removeBlock = (index: number) => {
    setBlocks((current) => current.length > 1 ? current.filter((_, i) => i !== index) : current);
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    setBlocks((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const runAction = async (action: () => Promise<void>, success: string) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
      await load();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "L’opération n’a pas abouti.");
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = (content: CmsContent, status: string) => runAction(async () => {
    await authenticatedRequest(`/api/cms/contents/${content.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
  }, `Statut mis à jour : ${label(CMS_CONTENT_STATUSES, status)}.`);

  const archiveContent = (content: CmsContent) => runAction(async () => {
    await authenticatedRequest(`/api/cms/contents/${content.id}`, { method: "DELETE" });
  }, "Le contenu a été archivé.");

  const filtered = useMemo(() => contents, [contents]);

  const _readingTime = blocks.reduce((count, b) => count + (b.content ? b.content.split(/\s+/).length : 0), 0);

  return (
    <>
      <PageHeader
        eyebrow="TV+A CMS · Contenu structuré et API"
        title="Gestionnaire de contenu"
        description="Modèles de contenu, blocs structurés, workflow de publication, versions et métadonnées SEO. API headless pour diffusion multi-canal."
        actions={<div className="flex flex-wrap items-center gap-2">
          <Link href="/cms/articles/nouveau" className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-navy-3">+ Nouvel article</Link>
          <button type="button" onClick={openNewEditor} className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy">Autre contenu</button>
        </div>}
      />
      <div className="space-y-6 p-5 sm:p-8">
        {(error || notice) && <div role={error ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || notice}</div>}

        <section className="flex flex-wrap items-end gap-3 rounded-card border border-slate-200 bg-white p-5 shadow-sm">
          <label className="min-w-0 flex-1 space-y-1 text-xs font-semibold text-slate-600">Recherche
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void load(); }} placeholder="Titre, chapô, slug…" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal text-navy" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-600">Type
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal text-navy">
              <option value="all">Tous les types</option>
              {CMS_CONTENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-600">Statut
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal text-navy">
              <option value="all">Tous les statuts</option>
              {CMS_CONTENT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => void load()} className="rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white">Filtrer</button>
        </section>

        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold text-navy">Contenus · {filtered.length}</h2></div>
          {loading ? <p className="p-8 text-center text-sm text-slate-500">Chargement…</p> : !filtered.length ? <p className="p-8 text-center text-sm text-slate-500">Aucun contenu.</p> : (
            <ul className="divide-y divide-slate-100">
              {filtered.map((content) => (
                <li key={content.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-800">{label(CMS_CONTENT_TYPES, content.content_type)}</span>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusStyle[content.status] ?? "bg-slate-100 text-slate-700"}`}>{label(CMS_CONTENT_STATUSES, content.status)}</span>
                      {content.is_featured && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800">Mis en avant</span>}
                    </div>
                    <h3 className="mt-2 text-base font-bold text-navy">{content.title}</h3>
                    {content.excerpt && <p className="mt-1 text-sm text-slate-600">{content.excerpt}</p>}
                    <p className="mt-1 text-xs text-slate-400">/{content.slug} · v{content.version} · {_readingTime} mots · {content.author_name ?? "Auteur inconnu"}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {canWrite && (content.content_type === "article"
                      ? <Link href={`/cms/articles/${content.id}`} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy">Modifier</Link>
                      : <button type="button" onClick={() => void openEditor(content)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy">Modifier</button>)}
                    {canManage && content.status !== "archivee" && <button type="button" disabled={saving} onClick={() => void archiveContent(content)} className="rounded-lg px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">Archiver</button>}
                    {canManage && content.status === "brouillon" && <button type="button" disabled={saving} onClick={() => void changeStatus(content, "a_valider")} className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Soumettre</button>}
                    {canManage && content.status === "a_valider" && <button type="button" disabled={saving} onClick={() => void changeStatus(content, "validee")} className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">Valider</button>}
                    {canManage && content.status === "validee" && <button type="button" disabled={saving} onClick={() => void changeStatus(content, "publiee")} className="rounded-lg bg-green-50 px-3 py-2 text-xs font-semibold text-green-800">Publier</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {editorOpen && (
          <div role="dialog" aria-modal="true" aria-labelledby="cms-editor-title" className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4">
            <div className="max-h-[90vh] w-full max-w-4xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="cms-editor-title" className="text-xl font-black text-navy">{editingId ? "Modifier le contenu" : "Nouveau contenu"}</h2>
                  <p className="mt-1 text-sm text-slate-500">{CMS_TYPE_FIELDS[contentType as keyof typeof CMS_TYPE_FIELDS]?.description ?? "Modèle headless : titre, slug, blocs structurés, catégories, SEO et workflow de publication."}</p>
                </div>
                <button type="button" onClick={() => setEditorOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Fermer</button>
              </div>

              <div className="flex gap-2 border-b border-slate-100 pb-3">
                <button type="button" onClick={() => setPreviewMode(false)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${!previewMode ? "bg-navy text-white" : "text-slate-600 hover:bg-slate-100"}`}>Éditeur</button>
                <button type="button" onClick={() => setPreviewMode(true)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${previewMode ? "bg-navy text-white" : "text-slate-600 hover:bg-slate-100"}`}>Aperçu</button>
              </div>

              {previewMode ? (
                <article className="prose max-w-none space-y-4">
                  <h1 className="text-2xl font-black text-navy">{title || "Sans titre"}</h1>
                  {excerpt && <p className="text-lg text-slate-600">{excerpt}</p>}
                  {blocks.map((block, i) => (
                    <div key={i}>
                      {block.type === "heading" && <h2 className="text-xl font-bold text-navy mt-4">{block.content}</h2>}
                      {block.type === "paragraph" && <p className="text-sm leading-7 text-slate-700">{block.content}</p>}
                      {block.type === "quote" && <blockquote className="border-l-4 border-accent pl-4 text-sm italic text-slate-600">{block.content}</blockquote>}
                      {block.type === "list" && <ul className="list-disc pl-5 text-sm text-slate-700">{(block.items ?? []).map((item, j) => <li key={j}>{item}</li>)}</ul>}
                      {block.type === "image" && block.url && <figure><img src={block.url} alt={block.alt ?? ""} className="rounded-lg max-w-full" /><figcaption className="text-xs text-slate-500 mt-1">{block.caption}</figcaption></figure>}
                      {block.type === "divider" && <hr className="border-slate-200" />}
                      {block.type === "embed" && block.url && <div className="rounded-lg bg-slate-50 p-4 text-xs text-slate-500">Intégration : {block.url}</div>}
                    </div>
                  ))}
                </article>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    {!editingId && <label className={labelClass}>Type de contenu
                      <select value={contentType} onChange={(e) => setContentType(e.target.value)} className={fieldClass}>
                        {CMS_CONTENT_TYPES.filter(t => t.value !== "article").map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                    </label>
                    <label className={labelClass}>Titre
                      <input required maxLength={300} value={title} onChange={(e) => { setTitle(e.target.value); if (!editingId) setSlug(slugify(e.target.value)); }} className={fieldClass} placeholder="Titre du contenu" />
                    </label>
                    <label className={labelClass}>Slug (URL)
                      <input maxLength={200} value={slug} onChange={(e) => setSlug(e.target.value)} className={fieldClass} placeholder="mon-article" />
                    </label>
                    <label className={labelClass}>Catégorie
                      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={fieldClass}>
                        <option value="">Sans catégorie</option>
                        {categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.label}</option>)}
                      </select>
                    </label>
                    {hasField(contentType as CmsContentType, "tags") && <label className={labelClass}>Tags (séparés par des virgules)
                      <input value={tags} onChange={(e) => setTags(e.target.value)} className={fieldClass} placeholder="politique, gabon, actualité" />
                    </label>}
                  </div>
                  <label className={labelClass}>Chapô / Extrait
                    <textarea rows={2} maxLength={500} value={excerpt} onChange={(e) => setExcerpt(e.target.value)} className={fieldClass} placeholder="Résumé court affiché dans les listes" />
                  </label>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-navy">Blocs de contenu</h3>
                      <div className="flex flex-wrap gap-1">
                        {CMS_BLOCK_TYPES.map((bt) => <button key={bt.value} type="button" onClick={() => addBlock(bt.value)} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100">{bt.label}</button>)}
                      </div>
                    </div>
                    {blocks.map((block, index) => (
                      <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">{label(CMS_BLOCK_TYPES, block.type)}</span>
                          <div className="flex gap-1">
                            <button type="button" onClick={() => moveBlock(index, -1)} disabled={index === 0} className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 disabled:opacity-30">↑</button>
                            <button type="button" onClick={() => moveBlock(index, 1)} disabled={index === blocks.length - 1} className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 disabled:opacity-30">↓</button>
                            <button type="button" onClick={() => removeBlock(index)} className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50">✕</button>
                          </div>
                        </div>
                        {block.type === "heading" && <input maxLength={300} value={block.content} onChange={(e) => updateBlock(index, { content: e.target.value })} className={fieldClass} placeholder="Titre de section" />}
                        {block.type === "paragraph" && <textarea rows={3} maxLength={12000} value={block.content} onChange={(e) => updateBlock(index, { content: e.target.value })} className={fieldClass} placeholder="Paragraphe de texte" />}
                        {block.type === "quote" && <textarea rows={2} maxLength={2000} value={block.content} onChange={(e) => updateBlock(index, { content: e.target.value })} className={fieldClass} placeholder="Citation" />}
                        {block.type === "list" && <textarea rows={3} value={(block.items ?? []).join("\n")} onChange={(e) => updateBlock(index, { items: e.target.value.split("\n").filter(Boolean) })} className={fieldClass} placeholder="Un élément par ligne" />}
                        {block.type === "image" && (
                          <div className="space-y-2">
                            <input type="url" value={block.url ?? ""} onChange={(e) => updateBlock(index, { url: e.target.value })} className={fieldClass} placeholder="URL de l’image" />
                            <input value={block.alt ?? ""} onChange={(e) => updateBlock(index, { alt: e.target.value })} className={fieldClass} placeholder="Texte alternatif" />
                            <input value={block.caption ?? ""} onChange={(e) => updateBlock(index, { caption: e.target.value })} className={fieldClass} placeholder="Légende" />
                          </div>
                        )}
                        {block.type === "video" && <input type="url" value={block.url ?? ""} onChange={(e) => updateBlock(index, { url: e.target.value })} className={fieldClass} placeholder="URL de la vidéo" />}
                        {block.type === "embed" && <input type="url" value={block.url ?? ""} onChange={(e) => updateBlock(index, { url: e.target.value })} className={fieldClass} placeholder="URL d’intégration" />}
                        {block.type === "divider" && <p className="text-xs text-slate-400">Séparateur horizontal</p>}
                      </div>
                    ))}
                  </div>

                  {hasField(contentType as CmsContentType, "interviewee") && <label className={labelClass}>Personne interviewée
                    <input maxLength={200} value={interviewee} onChange={(e) => setInterviewee(e.target.value)} className={fieldClass} placeholder="Nom de l’interviewé" />
                  </label>}
                  {hasField(contentType as CmsContentType, "location") && <label className={labelClass}>Lieu / localisation
                    <input maxLength={200} value={location} onChange={(e) => setLocation(e.target.value)} className={fieldClass} placeholder="Libreville, Gabon" />
                  </label>}
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className={labelClass}>Titre SEO
                      <input maxLength={200} value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className={fieldClass} placeholder="Titre pour les moteurs de recherche" />
                    </label>
                    <label className={labelClass}>Description SEO
                      <textarea rows={2} maxLength={300} value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} className={fieldClass} placeholder="Description pour les moteurs de recherche" />
                    </label>
                    <label className={labelClass}>Mots-clés (séparés par des virgules)
                      <input value={seoKeywords} onChange={(e) => setSeoKeywords(e.target.value)} className={fieldClass} placeholder="mot-clé1, mot-clé2" />
                    </label>
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                      <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} /> Mettre en avant
                    </label>
                    <label className={labelClass}>Date de publication programmée
                      <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className={fieldClass} />
                    </label>
                    <label className={labelClass}>Note de modification
                      <input maxLength={500} value={changeNote} onChange={(e) => setChangeNote(e.target.value)} className={fieldClass} placeholder="Résumé du changement" />
                    </label>
                  </div>

                  <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
                    <button type="button" onClick={() => setEditorOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Annuler</button>
                    <button type="button" disabled={saving} onClick={() => void saveContent()} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-50">{saving ? "Enregistrement…" : "Enregistrer le brouillon"}</button>
                    {editingId && <button type="button" disabled={saving} onClick={() => void saveContent("a_valider")} className="rounded-lg bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 disabled:opacity-50">Soumettre à validation</button>}
                    {editingId && <button type="button" disabled={saving} onClick={() => void saveContent("validee")} className="rounded-lg bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 disabled:opacity-50">Valider</button>}
                    {editingId && <button type="button" disabled={saving} onClick={() => void saveContent("publiee")} className="rounded-lg bg-green-50 px-4 py-2.5 text-sm font-semibold text-green-800 disabled:opacity-50">Publier</button>}
                  </div>

                  {editingId && versions.length > 0 && (
                    <details className="rounded-xl bg-slate-50 px-4 py-3">
                      <summary className="cursor-pointer text-sm font-semibold text-navy">Historique des versions ({versions.length})</summary>
                      <ol className="mt-3 space-y-2">
                        {versions.map((v) => <li key={v.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-700">v{v.version} · {v.title} · {label(CMS_CONTENT_STATUSES, v.status)}</span>
                          <span className="text-slate-400">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(v.created_at))} · {v.change_note}</span>
                        </li>)}
                      </ol>
                    </details>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
