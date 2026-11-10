import { NextResponse } from "next/server";
import { authorizeUser } from "@/lib/admin-api";
import { isCmsValue, CMS_CONTENT_STATUSES, CMS_CONTENT_TYPES } from "@/lib/cms";
import { safeArticleUrl } from "@/lib/cms-article-html";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canManageCms(role: string | null, roleMetiers: string[]) {
  return role === "admin" || roleMetiers.some((r) => ["directeur_information", "redacteur_en_chef", "chef_edition", "journaliste", "correspondant"].includes(r));
}

export async function GET(request: Request) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente") return NextResponse.json({ error: "Compte en attente." }, { status: 403 });
  if (!canManageCms(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La consultation des contenus éditoriaux est réservée aux profils autorisés." }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const status = params.get("status");
  const type = params.get("type");
  const search = (params.get("q") ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number(params.get("page") ?? "1"));
  const pageSize = 20;

  let query = authorization.client
    .from("cms_contents")
    .select("id, content_type, title, slug, excerpt, body, status, author_id, editor_id, category_id, featured_media_id, seo_title, seo_description, seo_keywords, scheduled_at, published_at, version, is_featured, reading_time_minutes, created_at, updated_at", { count: "exact" })
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (status && isCmsValue(CMS_CONTENT_STATUSES, status)) query = query.eq("status", status);
  if (type && isCmsValue(CMS_CONTENT_TYPES, type)) query = query.eq("content_type", type);
  if (search) {
    const escaped = search.replace(/[^a-zA-Z0-9\u00C0-\u024F\s-]/g, " ").replace(/\s+/g, " ").trim();
    if (escaped) query = query.or(`title.ilike.%${escaped}%,excerpt.ilike.%${escaped}%,slug.ilike.%${escaped}%`);
  }

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const authorIds = Array.from(new Set((data ?? []).flatMap((c) => c.author_id ? [c.author_id] : [])));
  const authors = authorIds.length
    ? await authorization.client.from("profiles").select("id, nom").in("id", authorIds)
    : { data: [], error: null };
  if (authors.error) return NextResponse.json({ error: authors.error.message }, { status: 500 });
  const authorNames = new Map((authors.data ?? []).map((p: { id: string; nom: string }) => [p.id, p.nom]));

  return NextResponse.json({
    contents: (data ?? []).map((c) => ({ ...c, author_name: c.author_id ? authorNames.get(c.author_id) ?? null : null })),
    total: count ?? 0,
    page,
    pageSize,
  });
}

export async function POST(request: Request) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente") return NextResponse.json({ error: "Compte en attente." }, { status: 403 });
  if (!canManageCms(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La création de contenu est réservée aux profils éditoriaux." }, { status: 403 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body)) return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const contentType = typeof body.contentType === "string" ? body.contentType : "";
  if (!title || title.length > 300) return NextResponse.json({ error: "Le titre est obligatoire (300 caractères maximum)." }, { status: 400 });
  if (!isCmsValue(CMS_CONTENT_TYPES, contentType)) return NextResponse.json({ error: "Le type de contenu est invalide." }, { status: 400 });

  const slug = typeof body.slug === "string" && body.slug.trim() ? body.slug.trim().slice(0, 200) : title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 200);

  if (body.byline !== undefined && (typeof body.byline !== "string" || body.byline.length > 200)) return NextResponse.json({ error: "La signature de l'article est trop longue." }, { status: 400 });
  let sourceUrl = "";
  let coverImageUrl = "";
  try {
    sourceUrl = safeArticleUrl(body.sourceUrl);
    coverImageUrl = safeArticleUrl(body.coverImageUrl);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "URL invalide." }, { status: 400 });
  }

  const { data, error } = await authorization.client
    .from("cms_contents")
    .insert({
      content_type: contentType,
      title,
      slug,
      excerpt: typeof body.excerpt === "string" ? body.excerpt.trim().slice(0, 500) : "",
      body: Array.isArray(body.body) ? body.body : [],
      category_id: typeof body.categoryId === "string" && UUID.test(body.categoryId) ? body.categoryId : null,
      status: "brouillon",
      author_id: authorization.userId,
      editor_id: authorization.userId,
      seo_title: typeof body.seoTitle === "string" ? body.seoTitle.trim().slice(0, 200) : "",
      seo_description: typeof body.seoDescription === "string" ? body.seoDescription.trim().slice(0, 300) : "",
      seo_keywords: Array.isArray(body.seoKeywords) ? body.seoKeywords.filter((k: unknown) => typeof k === "string").slice(0, 20) : [],
      is_featured: body.isFeatured === true,
      byline: typeof body.byline === "string" ? body.byline.trim() || "Rédaction TV+ Afrique" : "Rédaction TV+ Afrique",
      source_url: sourceUrl,
      cover_image_url: coverImageUrl,
      featured_media_id: typeof body.featuredMediaId === "string" && UUID.test(body.featuredMediaId) ? body.featuredMediaId : null,
    })
    .select("id, content_type, title, slug, excerpt, status, author_id, category_id, featured_media_id, seo_title, seo_description, seo_keywords, scheduled_at, published_at, version, is_featured, reading_time_minutes, created_at, updated_at")
    .single();
  if (error) return NextResponse.json({ error: error.code === "23505" ? "Ce slug existe déjà pour ce type de contenu." : error.message }, { status: error.code === "23505" ? 409 : 500 });

  await authorization.client.from("cms_content_versions").insert({
    content_id: data.id,
    version: 1,
    title: data.title,
    excerpt: data.excerpt,
    body: Array.isArray(body.body) ? body.body : [],
    seo_title: data.seo_title,
    seo_description: data.seo_description,
    seo_keywords: data.seo_keywords,
    status: "brouillon",
    changed_by: authorization.userId,
    change_note: "Création initiale",
  });

  return NextResponse.json({ content: data }, { status: 201 });
}
