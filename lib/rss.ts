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
  { id: "rfi-monde", name: "RFI Monde", url: "https://www.rfi.fr/fr/rss", category: "international", country: "International", language: "fr" },
  { id: "france24-monde", name: "France 24 Actualités", url: "https://www.france24.com/fr/rss", category: "international", country: "International", language: "fr" },
  { id: "lemonde-afrique", name: "Le Monde Afrique", url: "https://www.lemonde.fr/afrique/rss_full.xml", category: "afrique", country: "International", language: "fr" },
  { id: "gabonews", name: "Gabonews", url: "https://www.gabonews.com/spip.php?page=backend", category: "general", country: "Gabon", language: "fr" },
  { id: "infosgabon", name: "Infos Gabon", url: "https://fr.infosgabon.com/feed/", category: "general", country: "Gabon", language: "fr" },
  { id: "directinfosgabon", name: "Direct Infos Gabon", url: "https://directinfosgabon.com/feed/", category: "economie", country: "Gabon", language: "fr" },
  { id: "journaldugabon", name: "Journal du Gabon", url: "https://www.journaldugabon.com/feed/", category: "general", country: "Gabon", language: "fr" },
  { id: "agp", name: "Agence gabonaise de presse", url: "https://agpgabon.ga/feed/", category: "agence", country: "Gabon", language: "fr" },
  { id: "bbc-afrique", name: "BBC Afrique", url: "https://feeds.bbci.co.uk/afrique/rss.xml", category: "afrique", country: "International", language: "fr" },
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
      publishedAt: item.pubDate && !Number.isNaN(Date.parse(item.pubDate)) ? new Date(item.pubDate).toISOString() : "",
      source: feed.name,
      category: feed.category,
      country: feed.country,
      feedName: feed.name,
    }));
  } catch {
    return [];
  }
}

type GdeltArticle = { url?: string; title?: string; seendate?: string; domain?: string; language?: string };
/** Non-RSS discovery: GDELT DOC API returns article metadata and original URLs. */
export async function fetchGdeltNews(): Promise<RssArticle[]> {
  const queries = ['Gabon', '"Libreville" OR "Port-Gentil" OR "Franceville"', '"Afrique centrale" OR CEMAC'];
  const batches = await Promise.allSettled(queries.map(async (query, queryIndex) => {
    const params = new URLSearchParams({ query, mode: "artlist", format: "json", maxrecords: "75", timespan: "1d", sort: "datedesc" });
    const response = await fetch(`https://api.gdeltproject.org/api/v2/doc/doc?${params}`, {
      headers: { "User-Agent": "TV+A OS Editorial Watch/1.0", Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return [] as RssArticle[];
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object" || !("articles" in payload) || !Array.isArray(payload.articles)) return [];
    return (payload.articles as GdeltArticle[]).filter(item =>
      typeof item.url === "string" && /^https?:\/\//i.test(item.url) &&
      typeof item.title === "string" && item.title.trim().length > 10
    ).map((item, index) => ({
      id: `gdelt-${queryIndex}-${index}`, title: item.title!, link: item.url!,
      description: "", publishedAt: typeof item.seendate === "string" && /^\d{14}$/.test(item.seendate)
        ? `${item.seendate.slice(0,4)}-${item.seendate.slice(4,6)}-${item.seendate.slice(6,8)}T${item.seendate.slice(8,10)}:${item.seendate.slice(10,12)}:${item.seendate.slice(12,14)}Z`
        : "", source: item.domain || "GDELT", category: "decouverte",
      country: queryIndex === 2 ? "Afrique centrale" : "Gabon", feedName: "GDELT · découverte hors RSS",
    }));
  }));
  return batches.flatMap(batch => batch.status === "fulfilled" ? batch.value : []);
}

export async function fetchAllFeeds(feeds: RssFeed[] = DEFAULT_FEEDS): Promise<RssArticle[]> {
  const results = await Promise.allSettled([...feeds.map((feed) => fetchRssFeed(feed)), fetchGdeltNews()]);
  const articles: RssArticle[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      articles.push(...result.value);
    }
  }
  const unique = new Map<string, RssArticle>();
  for (const article of articles) {
    const key = article.link.replace(/\/$/, "").toLowerCase();
    if (key && !unique.has(key)) unique.set(key, article);
  }
  return Array.from(unique.values()).sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
}

// RSS descriptions are source material, not independently verified reporting.
// Keep titles stable for deduplication and avoid claims of corroboration.
export function remixArticle(article: RssArticle): { title: string; summary: string; content: string } {
  const summary = article.description.trim().slice(0, 300);
  return {
    title: article.title.trim(),
    summary,
    content: [
      "Proposition de veille — à vérifier avant rédaction et publication.",
      summary,
      `Source : ${article.source}`,
      `Lien original : ${article.link}`,
    ].filter(Boolean).join("\n\n"),
  };
}


/** Angles de traitement, non articles rédigés : toute affirmation doit être vérifiée. */
export function suggestEditorialAngles(article: Pick<RssArticle, "title" | "description" | "source" | "link">) {
  const subject = article.title.trim();
  return [
    { key: "faits", label: "Les faits et leur chronologie", title: `${subject} : ce que l’on sait et ce qui reste à confirmer`, brief: "Reconstituer les faits datés, identifier les sources primaires et signaler les inconnues." },
    { key: "impact", label: "Conséquences pour le public", title: `${subject} : quelles conséquences concrètes pour les populations ?`, brief: "Rechercher les effets documentés pour les citoyens, les entreprises et les services publics." },
    { key: "analyse", label: "Mise en perspective", title: `${subject} : les enjeux derrière l’annonce`, brief: "Comparer aux précédents, aux chiffres officiels et aux engagements vérifiables." },
    { key: "questions", label: "Questions à approfondir", title: `${subject} : cinq questions à éclaircir`, brief: "Préparer une enquête avec questions ouvertes et interlocuteurs à solliciter." },
  ].map(angle => ({ ...angle, sourceUrl: article.link, sourceName: article.source, verificationRequired: true }));
}
