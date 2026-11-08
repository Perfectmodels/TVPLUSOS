import { NextResponse } from "next/server";
import { fetchAllFeeds, remixArticle, suggestEditorialAngles } from "@/lib/rss";

export async function GET() {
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
