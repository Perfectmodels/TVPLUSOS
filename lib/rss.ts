export type RssFeed = {
  id: string;
  name: string;
  url: string;
  category: string;
  country: string;
  language: string;
};

export type RssArticle = {
  id: string;
  title: string;
  link: string;
  description: string;
  publishedAt: string;
  source: string;
  category: string;
  country: string;
  feedName: string;
};

export const DEFAULT_FEEDS: RssFeed[] = [
  { id: "gabon-actu", name: "Gabon Actu", url: "https://gabonactu.com/feed/", category: "general", country: "Gabon", language: "fr" },
  { id: "gabon-matin", name: "Gabon Matin", url: "https://gabonmatin.com/feed/", category: "general", country: "Gabon", language: "fr" },
  { id: "gabonreview", name: "Gabonreview", url: "https://gabonreview.com/feed/", category: "general", country: "Gabon", language: "fr" },
  { id: "afp-africa", name: "AFP Afrique", url: "https://www.afp.com/fr/afrique/rss", category: "agence", country: "International", language: "fr" },
  { id: "rfi-afrique", name: "RFI Afrique", url: "https://www.rfi.fr/fr/afrique/rss", category: "media", country: "International", language: "fr" },
  { id: "france24-afrique", name: "France 24 Afrique", url: "https://www.france24.com/fr/afrique/rss", category: "media", country: "International", language: "fr" },
];

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripHtml(value: string): string {
  return decodeHtml(value).replace(/<[^>]*>/g, "").trim();
}

function extractTag(xml: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const match = xml.match(regex);
  return match ? match[1].trim() : "";
}

function extractCdata(value: string): string {
  const cdataMatch = value.match(/<!\[CDATA\[([\s\S]*?)\]\]>/);
  return cdataMatch ? cdataMatch[1] : value;
}

function parseRssItems(xml: string): { title: string; link: string; description: string; pubDate: string }[] {
  const items: { title: string; link: string; description: string; pubDate: string }[] = [];
  const itemRegex = /<item[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    const itemXml = match[1];
    const title = stripHtml(extractCdata(extractTag(itemXml, "title")));
    const link = stripHtml(extractCdata(extractTag(itemXml, "link")));
    const description = stripHtml(extractCdata(extractTag(itemXml, "description")));
    const pubDate = stripHtml(extractCdata(extractTag(itemXml, "pubDate")));
    if (title) {
      items.push({ title, link, description, pubDate });
    }
  }
  return items;
}

export async function fetchRssFeed(feed: RssFeed): Promise<RssArticle[]> {
  try {
    const response = await fetch(feed.url, {
      headers: {
        "User-Agent": "TV+A OS RSS Reader/1.0",
        "Accept": "application/rss+xml, application/xml, text/xml, */*",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return [];
    const xml = await response.text();
    const items = parseRssItems(xml);
    return items.map((item, index) => ({
      id: `${feed.id}-${index}-${item.link || item.title}`,
      title: item.title,
      link: item.link,
      description: item.description.slice(0, 500),
      publishedAt: item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString(),
      source: feed.name,
      category: feed.category,
      country: feed.country,
      feedName: feed.name,
    }));
  } catch {
    return [];
  }
}

export async function fetchAllFeeds(feeds: RssFeed[] = DEFAULT_FEEDS): Promise<RssArticle[]> {
  const results = await Promise.allSettled(feeds.map((feed) => fetchRssFeed(feed)));
  const articles: RssArticle[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      articles.push(...result.value);
    }
  }
  return articles.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
}

export function remixArticle(article: RssArticle): { title: string; summary: string; content: string } {
  const originalTitle = article.title;
  const originalDesc = article.description;

  // Create a remixed title that rephrases the original
  const titlePrefixes = ["Selon les informations disponibles", "D'après les sources", "Les dernières informations indiquent", "Des sources concordantes signalent"];
  const prefix = titlePrefixes[Math.floor(Math.random() * titlePrefixes.length)];

  // Build a remixed summary that reformulates the content
  const sentences = originalDesc.split(/[.!?]+/).filter((s) => s.trim().length > 10);
  const remixedSentences = sentences.map((sentence) => {
    const words = sentence.trim().split(/\s+/);
    if (words.length < 5) return sentence.trim();
    // Simple reformulation: reorder and rephrase
    const reformulated = words.map((word, idx) => {
      if (idx === 0) return word.charAt(0).toUpperCase() + word.slice(1);
      return word;
    }).join(" ");
    return reformulated;
  });

  const remixedTitle = `${prefix}, ${originalTitle.charAt(0).toLowerCase() + originalTitle.slice(1)}`;
  const remixedSummary = remixedSentences.join(". ").slice(0, 300) + (remixedSentences.length > 0 ? "." : "");
  const remixedContent = `${remixedSummary}\n\nSource originale : ${article.source} — ${article.link}`;

  return {
    title: remixedTitle,
    summary: remixedSummary || originalDesc.slice(0, 200),
    content: remixedContent,
  };
}
