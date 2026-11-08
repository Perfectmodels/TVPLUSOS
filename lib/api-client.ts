import { supabase } from "@/lib/supabase";

export async function authenticatedRequest(path: string, init: RequestInit = {}) {
  if (!supabase) throw new Error("Supabase n’est pas configuré.");

  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(`Session indisponible : ${error.message}`);
  if (!data.session) throw new Error("Votre session a expiré. Reconnectez-vous.");

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${data.session.access_token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  const response = await fetch(path, { ...init, headers });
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
}
