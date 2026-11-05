export const DIGITAL_PLATFORMS = [
  { value: "site", label: "Site Internet" },
  { value: "application", label: "Application mobile" },
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "x", label: "X" },
  { value: "tiktok", label: "TikTok" },
  { value: "youtube", label: "YouTube" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "messagerie", label: "Messagerie" },
  { value: "partenaire", label: "Plateforme partenaire" },
] as const;

export const PUBLICATION_STATUSES = [
  { value: "brouillon", label: "Brouillon" },
  { value: "en_preparation", label: "En préparation" },
  { value: "a_valider", label: "À valider" },
  { value: "validee", label: "Validée" },
  { value: "programmee", label: "Programmée" },
  { value: "publiee", label: "Publiée" },
  { value: "refusee", label: "Refusée" },
  { value: "archivee", label: "Archivée" },
] as const;

export type DigitalPlatform = (typeof DIGITAL_PLATFORMS)[number]["value"];
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number]["value"];

export const isDigitalValue = <T extends readonly { value: string }[]>(values: T, value: unknown): value is T[number]["value"] =>
  typeof value === "string" && values.some((item) => item.value === value);
