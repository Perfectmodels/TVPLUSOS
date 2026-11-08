import { NextResponse } from "next/server";
import { fetchAllFeeds, remixArticle, suggestEditorialAngles } from "@/lib/rss";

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

// Scheduled cron is the sole writer into editorial_watch_items and cms_contents.
export async function POST() {
  return NextResponse.json({ error: "Import manuel désactivé. La collecte est planifiée automatiquement." }, { status: 405, headers: { Allow: "GET" } });
}
