"use client";


import {confirmAction} from "@/components/action-confirmation";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { authenticatedRequest } from "@/lib/api-client";
import { PageHeader } from "@/components/page-header";

type Watch = { id: string; title: string; summary: string; source_url: string; detected_at: string; country: string };
type Block = { type: string; content: string; items?: string[] };
type Draft = {
  id: string; title: string; excerpt: string; body: Block[]; status: string;
  seo_title: string; seo_description: string; category_id: string | null;
  featured_media_id: string | null;
  featured_media?: { id: string; url: string; title: string } | null;
};
type Category = { id: string; label: string };

const ALLOWED = new Set(["P", "DIV", "BR", "B", "STRONG", "I", "EM", "U", "S", "SPAN", "FONT", "H2", "H3", "UL", "OL", "LI", "BLOCKQUOTE"]);
const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH", "FORM", "INPUT", "BUTTON", "VIDEO", "AUDIO"]);

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function cleanHtml(html: string) {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const elements = Array.from(parsed.body.querySelectorAll("*")).reverse();
  for (const element of elements) {
    if (DROP.has(element.tagName)) { element.remove(); continue; }
    if (!ALLOWED.has(element.tagName)) { element.replaceWith(...Array.from(element.childNodes)); continue; }

    const style = element.getAttribute("style") || "";
    const color = /(?:^|;)\s*color\s*:\s*(#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))\s*(?:;|$)/i.exec(style)?.[1];
    const fontSize = /(?:^|;)\s*font-size\s*:\s*(\d{1,2}px)\s*(?:;|$)/i.exec(style)?.[1];
    const fontColor = element.tagName === "FONT" ? element.getAttribute("color") : null;
    const fontScale = element.tagName === "FONT" ? element.getAttribute("size") : null;
    for (const attribute of Array.from(element.attributes)) element.removeAttribute(attribute.name);
    if (element.tagName === "SPAN" && (color || fontSize)) {
      element.setAttribute("style", [color && `color:${color}`, fontSize && `font-size:${fontSize}`].filter(Boolean).join(";"));
    }
    if (element.tagName === "FONT") {
      if (fontColor && /^#[0-9a-f]{3,8}$/i.test(fontColor)) element.setAttribute("color", fontColor);
      if (fontScale && /^[1-7]$/.test(fontScale)) element.setAttribute("size", fontScale);
    }
  }
  return parsed.body.innerHTML;
}

function blocksToHtml(blocks: Block[]) {
  if (blocks.length === 1 && /^\s*<(p|div|h2|h3|ul|ol|blockquote|font|span)\b/i.test(blocks[0].content)) {
    return cleanHtml(blocks[0].content);
  }
  return blocks.map(block => {
    const text = escapeHtml(block.type === "list" ? (block.items || []).join("\n") : block.content || "").replace(/\n/g, "<br>");
    if (block.type === "heading") return `<h2>${text}</h2>`;
    if (block.type === "quote") return `<blockquote>${text}</blockquote>`;
    return `<p>${text}</p>`;
  }).join("");
}

export function WatchDraftEditor({ itemId }: { itemId: string }) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [watch, setWatch] = useState<Watch | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState("");
  const [seo, setSeo] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageId, setImageId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const info = await authenticatedRequest(`/api/editorial/watch/${encodeURIComponent(itemId)}/draft`) as { watch: Watch; contentId: string | null };
      setWatch(info.watch);
      const link = info.contentId ? { contentId: info.contentId } :
        await authenticatedRequest(`/api/editorial/watch/${encodeURIComponent(itemId)}/draft`, { method: "POST" }) as { contentId: string };
      const [rawDraft, categoryResponse] = await Promise.all([
        authenticatedRequest(`/api/cms/contents/${link.contentId}`) as Promise<{ content: Draft }>,
        fetch("/api/cms/categories").then(response => response.json()) as Promise<{ categories: Category[] }>,
      ]);
      const entry = rawDraft.content;
      setDraft(entry);
      setTitle(entry.title);
      setSeo(entry.seo_description || entry.seo_title || "");
      setCategoryId(entry.category_id || "");
      setImageUrl(entry.featured_media?.url || "");
      setImageId(entry.featured_media_id || null);
      setCategories(Array.isArray(categoryResponse.categories) ? categoryResponse.categories : []);
      if (editorRef.current) editorRef.current.innerHTML = blocksToHtml(entry.body || []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d’ouvrir le brouillon.");
    } finally { setLoading(false); }
  }, [itemId]);

  useEffect(() => { void load(); }, [load]);

  function format(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
  }

  async function uploadImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const form = new FormData();
      form.append("image", file);
      const response = await authenticatedRequest("/api/cms/media/upload", { method: "POST", body: form }) as { media: { id: string; url: string; title: string } };
      setImageUrl(response.media.url);
      setImageId(response.media.id);
      setNotice("Image téléversée. Enregistrez le brouillon pour l’associer à l’article.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Échec du téléversement."); }
    finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function save(submit: boolean) {
    if (!draft || !editorRef.current || saving) return;
    if (!title.trim()) { setError("Le titre de l’article est obligatoire."); return; }
    if (submit && !await confirmAction("Soumettre cet article à la validation de la rédaction ?")) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const html = cleanHtml(editorRef.current.innerHTML);
      const text = new DOMParser().parseFromString(html, "text/html").body.textContent?.trim() || "";
      const status = submit ? (draft.status === "brouillon" || draft.status === "en_redaction" ? "a_valider" : undefined) : undefined;
      if (submit && !status) throw new Error("Cet article est déjà en validation ou dans un autre état. Utilisez le CMS pour les changements de statut.");
      const payload = {
        title: title.trim(),
        seoTitle: title.trim().slice(0, 200),
        seoDescription: seo.trim().slice(0, 300),
        excerpt: text.slice(0, 500),
        body: [{ type: "paragraph", content: html }],
        categoryId: categoryId || null,
        featuredMediaId: imageId,
        changeNote: submit ? "Soumission pour validation" : "Enregistrement du brouillon",
        ...(status ? { status } : {}),
      };
      await authenticatedRequest(`/api/cms/contents/${draft.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      setDraft({ ...draft, title: title.trim(), seo_description: seo, category_id: categoryId || null, featured_media_id: imageId, status: status || draft.status });
      setNotice(submit ? "Article soumis pour validation. Aucune publication automatique." : "Brouillon enregistré.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Enregistrement impossible."); }
    finally { setSaving(false); }
  }

  return (
    <>
      <PageHeader eyebrow="TV+A OS · Rédaction" title="Rédiger l’actualité" description="Un éditeur simple, comme un document Word. Vérifiez les faits et les sources avant validation." />
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-7">
        <Link href="/veille" className="inline-flex items-center gap-2 text-sm font-semibold text-blue-800 hover:underline">← Retour à la veille</Link>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
        {loading ? <div className="rounded-2xl bg-white p-10 text-center text-slate-500">Ouverture du brouillon…</div> : !draft ? null : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">{draft.status === "brouillon" ? "En attente de rédaction" : draft.status === "a_valider" ? "En attente de validation" : draft.status.replace(/_/g, " ")}</span>
              {watch?.source_url && <a href={watch.source_url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-blue-700 underline">Consulter l’actualité originale</a>}
            </div>
            <div className="space-y-6 p-5 sm:p-8">
              <label className="block space-y-2">
                <span className="text-sm font-bold text-slate-800">Titre de l’article</span>
                <input value={title} maxLength={300} onChange={event => setTitle(event.target.value)} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-xl font-bold text-navy focus:border-blue-600 focus:outline-none" placeholder="Titre de votre article" />
              </label>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block space-y-2">
                  <span className="text-sm font-bold text-slate-800">Texte SEO</span>
                  <textarea value={seo} maxLength={300} rows={3} onChange={event => setSeo(event.target.value)} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm leading-6 focus:border-blue-600 focus:outline-none" placeholder="Résumé optimisé pour les moteurs de recherche" />
                </label>
                <label className="block space-y-2">
                  <span className="text-sm font-bold text-slate-800">Catégorie</span>
                  <select value={categoryId} onChange={event => setCategoryId(event.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm focus:border-blue-600 focus:outline-none">
                    <option value="">Choisir une catégorie</option>
                    {categories.map(category => <option key={category.id} value={category.id}>{category.label}</option>)}
                  </select>
                </label>
              </div>
              <section aria-label="Contenu de l’article" className="overflow-hidden rounded-xl border border-slate-300">
                <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-3 py-2">
                  <button type="button" onClick={() => format("bold")} className="rounded px-3 py-2 text-sm font-black hover:bg-white" aria-label="Gras">G</button>
                  <button type="button" onClick={() => format("italic")} className="rounded px-3 py-2 text-sm italic hover:bg-white" aria-label="Italique">I</button>
                  <button type="button" onClick={() => format("underline")} className="rounded px-3 py-2 text-sm underline hover:bg-white" aria-label="Souligné">S</button>
                  <span className="mx-1 h-6 border-l border-slate-300" />
                  <select aria-label="Taille des caractères" defaultValue="3" onChange={event => format("fontSize", event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs">
                    <option value="2">Petit</option><option value="3">Normal</option><option value="4">Grand</option><option value="5">Très grand</option>
                  </select>
                  <label className="flex items-center gap-2 rounded px-2 py-1 text-xs font-semibold text-slate-600">
                    Couleur <input type="color" defaultValue="#15203a" onChange={event => format("foreColor", event.target.value)} className="h-8 w-8 cursor-pointer rounded border-0 bg-transparent" />
                  </label>
                  <span className="mx-1 h-6 border-l border-slate-300" />
                  <button type="button" onClick={() => format("insertUnorderedList")} className="rounded px-3 py-2 text-xs font-semibold hover:bg-white" aria-label="Liste à puces">• Liste</button>
                  <button type="button" onClick={() => format("formatBlock", "h2")} className="rounded px-3 py-2 text-xs font-semibold hover:bg-white">Sous-titre</button>
                  <button type="button" onClick={() => format("formatBlock", "p")} className="rounded px-3 py-2 text-xs font-semibold hover:bg-white">Texte</button>
                </div>
                <div ref={editorRef} contentEditable suppressContentEditableWarning spellCheck role="textbox" aria-label="Contenu de l’article" aria-multiline="true"
                  className="min-h-[380px] w-full px-5 py-5 text-base leading-8 text-slate-800 outline-none focus:bg-blue-50/10 [&_blockquote]:border-l-4 [&_blockquote]:border-slate-300 [&_blockquote]:pl-4 [&_h2]:mb-3 [&_h2]:mt-5 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-6 [&_p]:mb-3" />
              </section>
              <section className="space-y-3 border-t border-slate-100 pt-5">
                <h2 className="text-sm font-bold text-slate-800">Image de couverture</h2>
                {imageUrl && <img src={imageUrl} alt="Image associée au brouillon" className="max-h-72 w-full rounded-xl bg-slate-100 object-contain" />}
                <label className="inline-flex cursor-pointer items-center rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-navy hover:bg-slate-50">
                  {uploading ? "Téléversement en cours…" : imageUrl ? "Remplacer l’image" : "Téléverser une image"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadImage} disabled={uploading || saving} className="sr-only" />
                </label>
                <p className="text-xs text-slate-500">JPEG, PNG ou WebP, jusqu’à 8 Mo. Le visuel est conservé en proportions originales.</p>
              </section>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 bg-slate-50 px-5 py-5 sm:px-8">
              <button type="button" disabled={saving || uploading} onClick={() => void save(false)} className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-navy hover:bg-slate-100 disabled:opacity-50">{saving ? "Enregistrement…" : "Enregistrer le brouillon"}</button>
              <button type="button" disabled={saving || uploading || !["brouillon", "en_redaction"].includes(draft.status)} onClick={() => void save(true)} className="rounded-xl bg-navy px-5 py-3 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50">Soumettre à validation</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
