/**
 * OpusClip REST integration. This module is server-only:
 * never import it from client components or expose the API key in responses.
 * API reference: https://help.opus.pro/api-reference/quickstart
 */

const BASE = "https://api.opus.pro/api";
const DEFAULT_TIMEOUT_MS = 15000;

export class OpusClipError extends Error {
  constructor(message: string, public readonly status = 502) {
    super(message);
    this.name = "OpusClipError";
  }
}

export function opusConfigured(): boolean {
  return Boolean(process.env.OPUSCLIP_API_KEY?.trim());
}

/** Accept HTTPS media URLs, never local/private hostnames or credentials. */
export function validVideoUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return false;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (!host.includes(".") || host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".test") ||
      host.endsWith(".invalid") || host.endsWith(".onion") || /^[\d.]+$/.test(host) ||
      host.includes(":")) return false;
    return true;
  } catch {
    return false;
  }
}

export function opusString(value: unknown, max = 200): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= max;
}

export function unwrapData(value: unknown): unknown {
  if (typeof value === "object" && value !== null && !Array.isArray(value) && "data" in value) {
    return (value as {data: unknown}).data;
  }
  return value;
}

export function opusProjectId(payload: unknown): string | null {
  const data = unwrapData(payload);
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    const item = data as Record<string, unknown>;
    const project = item.projectId ?? item.id;
    if (opusString(project, 160)) return project;
  }
  return null;
}

export type OpusClip = {
  id: string;
  clipId: string;
  title: string;
  previewUrl: string | null;
  exportUrl: string | null;
  description: string;
  durationSeconds: number | null;
};

export function parseClips(payload: unknown): OpusClip[] {
  const data = unwrapData(payload);
  const rows = Array.isArray(data) ? data : (typeof data === "object" && data !== null && "list" in data && Array.isArray((data as {list: unknown}).list))
    ? (data as {list: unknown[]}).list : [];
  return rows.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null && !Array.isArray(row))
    .map(row => {
      const id = typeof row.id === "string" ? row.id : "";
      const clipId = typeof row.curationId === "string" ? row.curationId : (id.includes(".") ? id.split(".").pop() ?? "" : "");
      return {
        id,
        clipId,
        title: typeof row.title === "string" ? row.title : "Extrait sans titre",
        previewUrl: safeExternalUrl(row.uriForPreview),
        exportUrl: safeExternalUrl(row.uriForExport),
        description: typeof row.description === "string" ? row.description : "",
        durationSeconds: typeof row.durationMs === "number" ? Math.round(row.durationMs / 1000) : null,
      };
    }).filter(row => Boolean(row.clipId));
}

export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try { return new URL(value).protocol === "https:" ? value : null; } catch { return null; }
}

export type SocialAccount = {
  postAccountId: string;
  subAccountId: string | null;
  platform: string;
  name: string;
};

export function parseSocialAccounts(payload: unknown): SocialAccount[] {
  const rows = unwrapData(payload);
  return (Array.isArray(rows) ? rows : [])
    .filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null && !Array.isArray(row))
    .filter(row => opusString(row.postAccountId, 200))
    .map(row => ({
      postAccountId: row.postAccountId as string,
      subAccountId: typeof row.subAccountId === "string" ? row.subAccountId : null,
      platform: typeof row.platform === "string" ? row.platform : "OTHER",
      name: typeof row.extUserName === "string" ? row.extUserName : "Compte connecté",
    }));
}

export async function opusRequest(path: string, init: RequestInit = {}): Promise<unknown> {
  const key = process.env.OPUSCLIP_API_KEY?.trim();
  if (!key) throw new OpusClipError("Clé OpusClip non configurée sur le serveur.", 503);
  if (!path.startsWith("/") || path.startsWith("//")) throw new OpusClipError("Chemin OpusClip invalide.", 400);
  const url = new URL(BASE + path);
  if (url.origin !== "https://api.opus.pro") throw new OpusClipError("Destination OpusClip invalide.", 400);
  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        ...(process.env.OPUSCLIP_ORG_ID ? { "x-opus-org-id": process.env.OPUSCLIP_ORG_ID } : {}),
      },
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
    if (!response.ok) {
      // Never echo arbitrary upstream responses: they may include request details.
      const message = response.status === 401 || response.status === 403 ? "OpusClip a refusé l'accès : vérifier le compte et la clé API."
        : response.status === 429 ? "Limite ou crédits OpusClip atteints. Réessayer plus tard."
        : response.status >= 500 ? "Service OpusClip temporairement indisponible."
        : "OpusClip a refusé la demande (HTTP " + response.status + ").";
      throw new OpusClipError(message, response.status === 429 ? 429 : 502);
    }
    if (response.status === 204) return { ok: true };
    return await response.json();
  } catch (error) {
    if (error instanceof OpusClipError) throw error;
    throw new OpusClipError("Connexion à OpusClip interrompue ou réponse invalide.", 502);
  }
}
