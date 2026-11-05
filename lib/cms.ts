export const CMS_CONTENT_TYPES = [
  { value: "article", label: "Article" },
  { value: "brief", label: "Brief" },
  { value: "chronique", label: "Chronique" },
  { value: "interview", label: "Interview" },
  { value: "reportage", label: "Reportage" },
  { value: "tribune", label: "Tribune" },
] as const;

export const CMS_CONTENT_STATUSES = [
  { value: "brouillon", label: "Brouillon" },
  { value: "en_redaction", label: "En rédaction" },
  { value: "a_valider", label: "À valider" },
  { value: "validee", label: "Validée" },
  { value: "programmee", label: "Programmée" },
  { value: "publiee", label: "Publiée" },
  { value: "refusee", label: "Refusée" },
  { value: "archivee", label: "Archivée" },
] as const;

export const CMS_BLOCK_TYPES = [
  { value: "heading", label: "Titre de section" },
  { value: "paragraph", label: "Paragraphe" },
  { value: "quote", label: "Citation" },
  { value: "list", label: "Liste" },
  { value: "image", label: "Image" },
  { value: "video", label: "Vidéo" },
  { value: "embed", label: "Intégration" },
  { value: "divider", label: "Séparateur" },
] as const;

export type CmsContentType = (typeof CMS_CONTENT_TYPES)[number]["value"];
export type CmsContentStatus = (typeof CMS_CONTENT_STATUSES)[number]["value"];
export type CmsBlockType = (typeof CMS_BLOCK_TYPES)[number]["value"];

export const isCmsValue = <T extends readonly { value: string }[]>(values: T, value: unknown): value is T[number]["value"] =>
  typeof value === "string" && values.some((item) => item.value === value);

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);
}

export function estimateReadingTime(body: { type: string; content?: string }[]): number {
  const words = body.reduce((count, block) => {
    if (block.content) return count + block.content.split(/\s+/).length;
    return count;
  }, 0);
  return Math.max(1, Math.ceil(words / 200));
}
