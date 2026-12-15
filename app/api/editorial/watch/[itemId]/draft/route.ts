import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authorizeProduction } from "@/lib/admin-api";
import { slugify } from "@/lib/cms";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function authorized(role: string | null, roles: string[]) {
  return role === "admin" || roles.some(name => ["directeur_information", "redacteur_en_chef", "chef_edition", "journaliste", "correspondant"].includes(name));
}

type Context = { params: { itemId: string } };

async function resolveWatch(request: Request, id: string) {
  const auth = await authorizeProduction(request,["editorial","cms"]);
  if ("response" in auth) return { response: auth.response };
  if (auth.appRole === "en_attente" || !authorized(auth.appRole, auth.roleMetiers)) {
    return { response: NextResponse.json({ error: "Accès réservé à la rédaction." }, { status: 403 }) };
  }
  if (!UUID.test(id)) return { response: NextResponse.json({ error: "Actualité introuvable." }, { status: 404 }) };
  const { data: watch, error } = await auth.client.from("editorial_watch_items")
    .select("id,title,summary,content,source_url,country,status,detected_at")
    .eq("id", id).is("archived_at", null).maybeSingle();
  if (error) return { response: NextResponse.json({ error: error.message }, { status: 500 }) };
  if (!watch) return { response: NextResponse.json({ error: "Actualité introuvable." }, { status: 404 }) };
  return { auth, watch };
}

async function findDraft(client: SupabaseClient, watch: { id: string; title: string; source_url: string }) {
  // New ingestions carry a stable watch identifier; older ingestions can be located by their slugs.
  const marker = `veille:${watch.id}`;
  const { data: tagged, error: taggedError } = await client.from("cms_contents")
    .select("id").contains("seo_keywords", [marker]).is("archived_at", null).limit(1);
  if (taggedError) throw taggedError;
  if (tagged?.length) return tagged[0].id as string;

  const hash = createHash("sha256").update(watch.source_url || watch.id).digest("hex").slice(0, 12);
  const slugs = [(slugify(watch.title).slice(0, 135) || "veille") + "-" + hash, slugify(watch.title)];
  for (const slug of slugs) {
    const { data, error } = await client.from("cms_contents").select("id")
      .eq("slug", slug).eq("content_type", "article").is("archived_at", null).limit(1);
    if (error) throw error;
    if (data?.length) return data[0].id as string;
  }
  return null;
}

export async function GET(request: Request, { params }: Context) {
  const result = await resolveWatch(request, params.itemId);
  if ("response" in result) return result.response;
  try {
    const contentId = await findDraft(result.auth.client, result.watch);
    return NextResponse.json({ watch: result.watch, contentId, needsDraft: !contentId });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Brouillon introuvable." }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: Context) {
  const result = await resolveWatch(request, params.itemId);
  if ("response" in result) return result.response;
  try {
    const existing = await findDraft(result.auth.client, result.watch);
    if (existing) return NextResponse.json({ contentId: existing });

    const watch = result.watch;
    const marker = `veille:${watch.id}`;
    const slug = (slugify(watch.title).slice(0, 130) || "veille") + "-" +
      createHash("sha256").update(watch.source_url || watch.id).digest("hex").slice(0, 12);
    const { data, error } = await result.auth.client.from("cms_contents").insert({
      content_type: "article",
      title: watch.title.slice(0, 300),
      slug,
      excerpt: (watch.summary || "").slice(0, 500),
      body: [{ type: "paragraph", content: (watch.summary || watch.content || "").slice(0, 12000) }],
      status: "brouillon",
      author_id: result.auth.userId,
      editor_id: result.auth.userId,
      seo_title: watch.title.slice(0, 200),
      seo_description: (watch.summary || "").slice(0, 300),
      seo_keywords: [marker],
      is_featured: false,
    }).select("id").single();
    if (error) {
      if (error.code === "23505") {
        const recovered = await findDraft(result.auth.client, watch);
        if (recovered) return NextResponse.json({ contentId: recovered });
      }
      throw error;
    }
    return NextResponse.json({ contentId: data.id }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de préparer le brouillon." }, { status: 500 });
  }
}
