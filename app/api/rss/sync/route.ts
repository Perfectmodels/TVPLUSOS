import { NextResponse } from "next/server";
import { authorizeUser } from "@/lib/admin-api";
import { fetchAllFeeds, remixArticle, suggestEditorialAngles } from "@/lib/rss";
import { slugify } from "@/lib/cms";
import { hasBusinessRole } from "@/lib/types";

export async function GET() {
  // Public endpoint: fetch RSS feeds and return remixed articles (no DB writes)
  try {
    const articles = await fetchAllFeeds();
    const remixed = articles.map((article) => ({
      ...article,
      remixed: remixArticle(article),
      angles: suggestEditorialAngles(article),
    }));
    return NextResponse.json({ articles: remixed, count: remixed.length, refreshedAt: new Date().toISOString() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Impossible de récupérer les flux RSS.", articles: [] },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  // Authenticated endpoint: fetch RSS feeds and auto-integrate into CMS + veille
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente") {
    return NextResponse.json({ error: "Compte en attente." }, { status: 403 });
  }

  const canManage = authorization.appRole === "admin" ||
    hasBusinessRole(authorization.roleMetiers, "directeur_information") ||
    hasBusinessRole(authorization.roleMetiers, "redacteur_en_chef") ||
    hasBusinessRole(authorization.roleMetiers, "chef_edition") ||
    hasBusinessRole(authorization.roleMetiers, "journaliste") ||
    hasBusinessRole(authorization.roleMetiers, "correspondant");

  if (!canManage) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  try {
    const articles = await fetchAllFeeds();
    const remixed = articles.map((article) => ({
      ...article,
      remixed: remixArticle(article),
      angles: suggestEditorialAngles(article),
    }));

    // Auto-integrate: create CMS content entries for new articles (dedup by slug)
    let created = 0;
    let skipped = 0;
    for (const article of remixed.slice(0, 30)) {
      // Prefer the original URL over a title to identify imported news.
      if (!article.link || !/^https?:\/\//i.test(article.link)) { skipped++; continue; }
      const { data: knownSource, error: sourceError } = await authorization.client
        .from("editorial_watch_items")
        .select("id")
        .eq("source_url", article.link)
        .limit(1);
      if (sourceError) throw sourceError;
      if (knownSource?.length) { skipped++; continue; }
      const slug = slugify(article.remixed.title).slice(0, 200);
      // Check if already exists
      const { data: existing } = await authorization.client
        .from("cms_contents")
        .select("id")
        .eq("slug", slug)
        .eq("content_type", "article")
        .maybeSingle();

      if (existing) {
        skipped++;
        continue;
      }

      const { error: insertError } = await authorization.client
        .from("cms_contents")
        .insert({
          content_type: "article",
          title: article.remixed.title,
          slug,
          excerpt: article.remixed.summary.slice(0, 500),
          body: [{ type: "paragraph", content: article.remixed.content }],
          status: "brouillon",
          author_id: authorization.userId,
          editor_id: authorization.userId,
          seo_title: article.remixed.title.slice(0, 200),
          seo_description: article.remixed.summary.slice(0, 300),
          is_featured: false,
        });

      if (insertError) {
        if (insertError.code === "23505") { skipped++; continue; }
        throw insertError;
      }
      created++;
      const { error: watchError } = await authorization.client.from("editorial_watch_items").insert({
          title: article.remixed.title.slice(0, 200),
          content: article.remixed.content,
          summary: article.remixed.summary,
          source_url: article.link,
          country: article.country,
          urgency: "normale",
          reliability: "inconnue",
          status: "nouveau",
          created_by: authorization.userId,
          updated_by: authorization.userId,
        });
      if (watchError) throw watchError;
    }

    return NextResponse.json({
      articles: remixed,
      count: remixed.length,
      created,
      skipped,
      refreshedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Erreur lors de la synchronisation RSS.", articles: [] },
      { status: 500 },
    );
  }
}
