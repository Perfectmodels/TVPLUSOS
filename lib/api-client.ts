import { supabase } from "@/lib/supabase";
import { withTimeout } from "@/lib/async-timeout";

export async function authenticatedRequest(path: string, init: RequestInit & {timeoutMs?:number} = {}) {
  if (!supabase) throw new Error("Supabase n’est pas configuré.");

  const { data, error } = await withTimeout(supabase.auth.getSession(), 10000, "La session ne répond pas. Réessayez ou reconnectez-vous.");
  if (error) throw new Error(`Session indisponible : ${error.message}`);
  if (!data.session) throw new Error("Votre session a expiré. Reconnectez-vous.");

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${data.session.access_token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  const controller = new AbortController();
  const relayAbort = () => controller.abort(init.signal?.reason);
  if (init.signal?.aborted) relayAbort();
  init.signal?.addEventListener("abort", relayAbort, { once: true });
  const {timeoutMs=25000,...fetchInit}=init;
  const timer = setTimeout(() => controller.abort(), Math.min(60000,Math.max(1000,timeoutMs)));
  try {
  const response = await fetch(path, { ...fetchInit, headers, signal: controller.signal, cache: "no-store" });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Le serveur a retourné une réponse invalide.");
  }
  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof payload.error === "string"
        ? payload.error
        : "La requête a échoué.";
    throw new Error(message);
  }
  return payload;
  } catch (cause) {
    if (controller.signal.aborted && !init.signal?.aborted) throw new Error("Le serveur met trop de temps à répondre. Réessayez dans quelques instants.");
    throw cause;
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", relayAbort);
  }
}
