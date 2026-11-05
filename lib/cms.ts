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

// Content type field configurations - determines which fields appear in the editor for each type
export const CMS_TYPE_FIELDS: Record<CmsContentType, {
  label: string;
  description: string;
  fields: string[];
  defaultBlocks: { type: string; content: string }[];
}> = {
  article: {
    label: "Article",
    description: "Article journalistique standard avec titre, chapô, corps et médias.",
    fields: ["title", "slug", "excerpt", "body", "category", "tags", "featuredImage", "seoTitle", "seoDescription", "isFeatured"],
    defaultBlocks: [{ type: "paragraph", content: "" }],
  },
  brief: {
    label: "Brief",
    description: "Information courte et synthétique.",
    fields: ["title", "slug", "excerpt", "body", "category", "tags"],
    defaultBlocks: [{ type: "paragraph", content: "" }],
  },
  chronique: {
    label: "Chronique",
    description: "Texte d’opinion ou d’analyse signé.",
    fields: ["title", "slug", "excerpt", "body", "category", "tags", "featuredImage", "seoTitle", "seoDescription", "isFeatured"],
    defaultBlocks: [{ type: "paragraph", content: "" }],
  },
  interview: {
    label: "Interview",
    description: "Entretien avec questions et réponses.",
    fields: ["title", "slug", "excerpt", "body", "category", "tags", "featuredImage", "interviewee", "seoTitle", "seoDescription", "isFeatured"],
    defaultBlocks: [{ type: "quote", content: "" }, { type: "paragraph", content: "" }],
  },
  reportage: {
    label: "Reportage",
    description: "Reportage long avec sections et médias.",
    fields: ["title", "slug", "excerpt", "body", "category", "tags", "featuredImage", "location", "seoTitle", "seoDescription", "isFeatured"],
    defaultBlocks: [{ type: "heading", content: "" }, { type: "paragraph", content: "" }],
  },
  tribune: {
    label: "Tribune",
    description: "Tribune libre signée.",
    fields: ["title", "slug", "excerpt", "body", "category", "tags", "featuredImage", "seoTitle", "seoDescription", "isFeatured"],
    defaultBlocks: [{ type: "paragraph", content: "" }],
  },
};

export function hasField(type: CmsContentType, field: string): boolean {
  return CMS_TYPE_FIELDS[type].fields.includes(field);
}

export function estimateReadingTime(body: { type: string; content?: string }[]): number {
  const words = body.reduce((count, block) => {
    if (block.content) return count + block.content.split(/\s+/).length;
    return count;
  }, 0);
  return Math.max(1, Math.ceil(words / 200));
}
