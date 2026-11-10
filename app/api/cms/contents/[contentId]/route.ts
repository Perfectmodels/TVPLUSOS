import { NextResponse } from "next/server";
import { authorizeUser } from "@/lib/admin-api";
import { isCmsValue, CMS_CONTENT_STATUSES } from "@/lib/cms";
import { safeArticleUrl } from "@/lib/cms-article-html";
import { canManageEditorial } from "@/lib/editorial";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canManageCms(role: string | null, roleMetiers: string[]) {
  return role === "admin" || roleMetiers.some((r) => ["directeur_information", "redacteur_en_chef", "chef_edition", "journaliste", "correspondant"].includes(r));
}

export async function GET(request: Request, { params }: { params: { contentId: string } }) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente") return NextResponse.json({ error: "Compte en attente." }, { status: 403 });
  if (!canManageCms(authorization.appRole, authorization.roleMetiers)) return NextResponse.json({ error: "Accès CMS non autorisé." }, { status: 403 });
  if (!UUID.test(params.contentId)) return NextResponse.json({ error: "Contenu introuvable." }, { status: 404 });

  const { data, error } = await authorization.client
    .from("cms_contents")
    .select("id, content_type, title, slug, excerpt, body, status, author_id, editor_id, category_id, featured_media_id, byline, source_url, cover_image_url, seo_title, seo_description, seo_keywords, scheduled_at, published_at, version, is_featured, reading_time_minutes, created_at, updated_at, archived_at")
    .eq("id", params.contentId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.archived_at) return NextResponse.json({ error: "Contenu introuvable." }, { status: 404 });

  const [versions, tags, category, media] = await Promise.all([
    authorization.client.from("cms_content_versions").select("id, version, title, status, change_note, changed_by, created_at").eq("content_id", params.contentId).order("version", { ascending: false }),
    authorization.client.from("cms_content_tags").select("tag_id").eq("content_id", params.contentId),
    data.category_id ? authorization.client.from("cms_categories").select("id, key, label").eq("id", data.category_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    data.featured_media_id ? authorization.client.from("cms_media").select("id, title, media_type, url, thumbnail_url, alt_text").eq("id", data.featured_media_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  if (versions.error) return NextResponse.json({ error: versions.error.message }, { status: 500 });

  return NextResponse.json({
    content: { ...data, category: category.data, featured_media: media.data },
    versions: versions.data ?? [],
    tags: tags.data ?? [],
  });
}

export async function PATCH(request: Request, { params }: { params: { contentId: string } }) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente") return NextResponse.json({ error: "Compte en attente." }, { status: 403 });
  if (!UUID.test(params.contentId)) return NextResponse.json({ error: "Contenu introuvable." }, { status: 404 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body) || !Object.keys(body).length) return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });

  const { data: current, error: currentError } = await authorization.client
    .from("cms_contents")
    .select("id, content_type, title, slug, excerpt, body, status, version, author_id, editor_id, category_id, featured_media_id, byline, source_url, cover_image_url, seo_title, seo_description, seo_keywords, scheduled_at, published_at, is_featured")
    .eq("id", params.contentId)
    .is("archived_at", null)
    .maybeSingle();
  if (currentError) return NextResponse.json({ error: currentError.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "Contenu introuvable." }, { status: 404 });

  if (body.expectedVersion !== undefined && (!Number.isSafeInteger(body.expectedVersion) || body.expectedVersion !== current.version)) {
    return NextResponse.json({ error: "Une nouvelle version de l'article existe. Rechargez avant d'enregistrer." }, { status: 409 });
  }
  const isAuthor = current.author_id === authorization.userId;
  const isEditor = canManageCms(authorization.appRole, authorization.roleMetiers);
  if (!isAuthor && !isEditor) return NextResponse.json({ error: "Vous ne pouvez pas modifier ce contenu." }, { status: 403 });
  if (["validee", "programmee", "publiee"].includes(current.status) && !canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La modification d'un contenu validé est réservée à la direction éditoriale." }, { status: 403 });
  }

  const changes: Record<string, unknown> = { editor_id: authorization.userId };
  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 300) return NextResponse.json({ error: "Le titre est invalide." }, { status: 400 });
    changes.title = body.title.trim();
  }
  if (body.slug !== undefined) {
    if (typeof body.slug !== "string" || !body.slug.trim() || body.slug.trim().length > 200) return NextResponse.json({ error: "Le slug est invalide." }, { status: 400 });
    changes.slug = body.slug.trim();
  }
  if (body.excerpt !== undefined) {
    if (typeof body.excerpt !== "string" || body.excerpt.length > 500) return NextResponse.json({ error: "Le chapô est trop long." }, { status: 400 });
    changes.excerpt = body.excerpt.trim();
  }
  if (body.body !== undefined) {
    if (!Array.isArray(body.body)) return NextResponse.json({ error: "Le corps du contenu est invalide." }, { status: 400 });
    changes.body = body.body;
  }
  if (body.categoryId !== undefined) {
    changes.category_id = body.categoryId === null ? null : (typeof body.categoryId === "string" && UUID.test(body.categoryId) ? body.categoryId : null);
  }
  if (body.featuredMediaId !== undefined) {
    changes.featured_media_id = body.featuredMediaId === null ? null : (typeof body.featuredMediaId === "string" && UUID.test(body.featuredMediaId) ? body.featuredMediaId : null);
  }
  if (body.seoTitle !== undefined) {
    if (typeof body.seoTitle !== "string" || body.seoTitle.length > 200) return NextResponse.json({ error: "Le titre SEO est trop long." }, { status: 400 });
    changes.seo_title = body.seoTitle.trim();
  }
  if (body.seoDescription !== undefined) {
    if (typeof body.seoDescription !== "string" || body.seoDescription.length > 300) return NextResponse.json({ error: "La description SEO est trop longue." }, { status: 400 });
    changes.seo_description = body.seoDescription.trim();
  }
  if (body.seoKeywords !== undefined) {
    if (!Array.isArray(body.seoKeywords) || !body.seoKeywords.every((k: unknown) => typeof k === "string")) return NextResponse.json({ error: "Les mots-clés SEO sont invalides." }, { status: 400 });
    changes.seo_keywords = body.seoKeywords.slice(0, 20);
  }
  if (body.scheduledAt !== undefined) {
    if (body.scheduledAt !== null && (typeof body.scheduledAt !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(body.scheduledAt))) return NextResponse.json({ error: "La date de programmation est invalide." }, { status: 400 });
    changes.scheduled_at = body.scheduledAt;
  }
  if (body.byline !== undefined) {
    if (typeof body.byline !== "string" || body.byline.length > 200) return NextResponse.json({error: "La signature de l'article est invalide."},{status:400});
    changes.byline = body.byline.trim() || "Rédaction TV+ Afrique";
  }
  if (body.sourceUrl !== undefined || body.coverImageUrl !== undefined) {
    try {
      if (body.sourceUrl !== undefined) changes.source_url = safeArticleUrl(body.sourceUrl);
      if (body.coverImageUrl !== undefined) changes.cover_image_url = safeArticleUrl(body.coverImageUrl);
    } catch (error) { return NextResponse.json({error: error instanceof Error ? error.message : "URL invalide."},{status:400}); }
  }
  if (body.isFeatured !== undefined) {
    if (typeof body.isFeatured !== "boolean") return NextResponse.json({ error: "Le statut mis en avant est invalide." }, { status: 400 });
    changes.is_featured = body.isFeatured;
  }
  if (body.status !== undefined) {
    if (!isCmsValue(CMS_CONTENT_STATUSES, body.status)) return NextResponse.json({ error: "Le statut est invalide." }, { status: 400 });
    const transitions: Record<string, readonly string[]> = {
      brouillon: ["en_redaction", "a_valider", "archivee"],
      en_redaction: ["brouillon", "a_valider", "archivee"],
      a_valider: ["validee", "refusee", "brouillon"],
      validee: ["programmee", "publiee", "archivee"],
      programmee: ["publiee", "a_valider", "archivee"],
      publiee: ["archivee"],
      refusee: ["brouillon", "en_redaction"],
      archivee: [],
    };
    if (!transitions[current.status]?.includes(body.status)) return NextResponse.json({ error: "Cette transition de statut n’est pas autorisée." }, { status: 409 });
    if (["validee", "programmee", "publiee"].includes(body.status) && !canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
      return NextResponse.json({error:"Cette validation est réservée à la direction éditoriale."},{status:403});
    }
    if (body.status === "programmee" && !(body.scheduledAt || current.scheduled_at)) return NextResponse.json({ error: "Une date de programmation est requise." }, { status: 400 });
    if (body.status === "publiee") changes.published_at = new Date().toISOString();
    if (body.status === "archivee") changes.archived_at = new Date().toISOString();
    changes.status = body.status;
  }

  if (Object.keys(changes).length > 1) changes.version = current.version + 1;

  if (Object.keys(changes).length === 1) return NextResponse.json({ error: "Aucune modification à enregistrer." }, { status: 400 });

  const { data, error } = await authorization.client
    .from("cms_contents")
    .update(changes)
    .eq("id", params.contentId)
    .eq("version", current.version)
    .is("archived_at", null)
    .select("id, content_type, title, slug, excerpt, status, author_id, editor_id, category_id, featured_media_id, byline, source_url, cover_image_url, seo_title, seo_description, seo_keywords, scheduled_at, published_at, version, is_featured, reading_time_minutes, created_at, updated_at")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Le contenu a été modifié par un autre utilisateur. Rechargez la fiche avant de réenregistrer." }, { status: 409 });

  if (Object.keys(changes).length > 1) {
    await authorization.client.from("cms_content_versions").insert({
      content_id: data.id,
      version: data.version,
      title: data.title,
      excerpt: data.excerpt,
      body: Array.isArray(body.body) ? body.body : current.body,
      seo_title: data.seo_title,
      seo_description: data.seo_description,
      seo_keywords: data.seo_keywords,
      status: data.status,
      changed_by: authorization.userId,
      change_note: typeof body.changeNote === "string" ? body.changeNote.trim().slice(0, 500) : "Modification",
    });
  }

  return NextResponse.json({ content: data });
}

export async function DELETE(request: Request, { params }: { params: { contentId: string } }) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente") return NextResponse.json({ error: "Compte en attente." }, { status: 403 });
  if (!UUID.test(params.contentId)) return NextResponse.json({ error: "Contenu introuvable." }, { status: 404 });

  const { data: content, error: lookupError } = await authorization.client
    .from("cms_contents")
    .select("id, title, author_id")
    .eq("id", params.contentId)
    .is("archived_at", null)
    .maybeSingle();
  if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 500 });
  if (!content) return NextResponse.json({ error: "Contenu introuvable." }, { status: 404 });

  const isAuthor = content.author_id === authorization.userId;
  const isEditor = canManageCms(authorization.appRole, authorization.roleMetiers);
  if (!isAuthor && !isEditor) return NextResponse.json({ error: "Vous ne pouvez pas archiver ce contenu." }, { status: 403 });

  const { error } = await authorization.client
    .from("cms_contents")
    .update({ status: "archivee", archived_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", params.contentId)
    .is("archived_at", null);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ archived: true });
}
