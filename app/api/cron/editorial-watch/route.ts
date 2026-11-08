import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "node:crypto";
import { fetchAllFeeds, remixArticle, suggestEditorialAngles } from "@/lib/rss";
import { slugify } from "@/lib/cms";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !supplied || !timingSafeEqual(Buffer.from(createHash("sha256").update(secret).digest("hex")), Buffer.from(createHash("sha256").update(supplied).digest("hex")))) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "Supabase non configuré." }, { status: 503 });
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const articles = (await fetchAllFeeds()).filter(a => /^https?:\/\//i.test(a.link)).slice(0, 60);
  let created = 0, skipped = 0;
  const errors: string[] = [];
  for (const article of articles) {
    const { data: known, error: lookupError } = await db.from("editorial_watch_items").select("id").eq("source_url", article.link).limit(1);
    if (lookupError) { errors.push(lookupError.message); continue; }
    if (known?.length) { skipped++; continue; }
    const remixed = remixArticle(article);
    const angles = suggestEditorialAngles(article);
    const { data: watch, error: watchError } = await db.from("editorial_watch_items").insert({
      title: article.title.slice(0, 200),
      content: [remixed.content, "Angles de traitement proposés (à documenter) :", ...angles.map(a => `• ${a.title} — ${a.brief}`)].join("\n\n"),
      summary: remixed.summary, source_url: article.link, country: article.country,
      urgency: "normale", reliability: "inconnue", status: "nouveau",
    }).select("id").single();
    if (watchError) { errors.push(watchError.message); continue; }
    const slug = (slugify(article.title).slice(0, 135) || "veille") + "-" + createHash("sha256").update(article.link).digest("hex").slice(0, 12);
    const { error: cmsError } = await db.from("cms_contents").insert({
      content_type: "article", title: article.title.slice(0, 300), slug,
      excerpt: remixed.summary.slice(0, 500),
      body: [
        { type: "paragraph", content: "Brouillon de veille automatique. Les faits doivent être recoupés avant publication." },
        { type: "paragraph", content: remixed.summary },
        { type: "paragraph", content: `Source initiale : ${article.source} — ${article.link}` },
        ...angles.map(a => ({ type: "paragraph", content: `Angle possible : ${a.title}. ${a.brief}` })),
      ],
      status: "a_valider", seo_title: article.title.slice(0, 200),
      seo_description: remixed.summary.slice(0, 300), is_featured: false,
    });
    if (cmsError) {
      errors.push(cmsError.message);
      await db.from("editorial_watch_items").delete().eq("id", watch.id);
      continue;
    }
    created++;
  }
  return NextResponse.json({ checked: articles.length, created, skipped, errors: errors.slice(0, 5), refreshedAt: new Date().toISOString() }, { status: errors.length ? 207 : 200 });
}
