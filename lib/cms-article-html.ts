/**
 * Article editor transport helpers.
 * Existing structured CMS blocks remain readable and are converted only when the
 * user explicitly saves in the TV+ Afrique-style article editor.
 */
export type ArticleBlock = {
  type: string;
  content: string;
  level?: number;
  items?: string[];
  url?: string;
  alt?: string;
  caption?: string;
};
export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
export function cmsArticleToHtml(blocks: ArticleBlock[]): string {
  return blocks.map(b => {
    if (b.type === "html") return b.content;
    if (b.type === "heading") return b.level === 3 ? "<h3>" + escapeHtml(b.content) + "</h3>" : "<h2>" + escapeHtml(b.content) + "</h2>";
    if (b.type === "paragraph") return "<p>" + escapeHtml(b.content) + "</p>";
    if (b.type === "quote") return "<blockquote>" + escapeHtml(b.content) + "</blockquote>";
    if (b.type === "list") return "<ul>" + (b.items ?? []).map(i => "<li>" + escapeHtml(i) + "</li>").join("") + "</ul>";
    if (b.type === "divider") return "<hr>";
    if (b.type === "image" && b.url) return '<figure><img src="' + escapeHtml(b.url) + '" alt="' + escapeHtml(b.alt ?? "") + '">' +
      (b.caption ? "<figcaption>" + escapeHtml(b.caption) + "</figcaption>" : "") + "</figure>";
    if (b.type === "video" && b.url) return '<p><a href="' + escapeHtml(b.url) + '">' + escapeHtml(b.url) + "</a></p>";
    if (b.type === "embed" && b.url) return '<p><a href="' + escapeHtml(b.url) + '">' + escapeHtml(b.url) + "</a></p>";
    return "";
  }).filter(Boolean).join("\n\n");
}
export function articleWordCount(html: string): number {
  return html.replace(/<[^>]*>/g, " ").replace(/&[a-zA-Z0-9#]+;/g, " ").trim().split(/\s+/).filter(Boolean).length;
}
export function articleBody(html: string): ArticleBlock[] {
  return [{ type: "html", content: html }];
}
export function safeArticleUrl(raw: unknown): string {
  if (typeof raw !== "string" || !raw.trim()) return "";
  if (raw.length > 2048) throw new Error("URL trop longue.");
  try {
    const parsed = new URL(raw);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
    return parsed.href;
  } catch { throw new Error("Utiliser une URL HTTP ou HTTPS valide."); }
}
/** Do not insert source HTML into the main application DOM. */
export function previewDocument(html: string): string {
  return '<!doctype html><html lang="fr"><head><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; img-src https: data:; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
    'body{font:16px/1.7 system-ui,sans-serif;color:#19253a;margin:20px;overflow-wrap:anywhere}img{max-width:100%;height:auto}' +
    'blockquote{border-left:4px solid #146c43;padding-left:16px;margin-left:0;color:#49566a}h2,h3{line-height:1.3}a{color:#1d4ed8}' +
    '</style></head><body>' + html + "</body></html>";
}
