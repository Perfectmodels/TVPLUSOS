import { supabase } from "@/lib/supabase";
import { notify, type ToastMessage } from "@/components/toast-viewport";
import { withTimeout } from "@/lib/async-timeout";

export async function authenticatedRequest(path: string, init: RequestInit & {timeoutMs?:number;feedback?:boolean} = {}) {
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
  const {timeoutMs=25000,feedback=true,...fetchInit}=init;
  const mutation=["POST","PUT","PATCH","DELETE"].includes((init.method??"GET").toUpperCase());
  const show=feedback&&mutation&&!/^(?:\/api\/notifications|\/api\/rss\/sync)(?:[/?]|$)/.test(path);
  let notified=false;
  function report(message:ToastMessage){if(show&&!notified&&!init.signal?.aborted){notified=true;notify(message)}}
  const timer = setTimeout(() => controller.abort(), Math.min(60000,Math.max(1000,timeoutMs)));
  try {
  const response = await fetch(path, { ...fetchInit, headers, signal: controller.signal, cache: "no-store" });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Le serveur a retourné une réponse invalide.");
  }
  const header=response.headers.get("X-TVPlus-Action");
  if(show&&header){try{const m=JSON.parse(decodeURIComponent(header)) as ToastMessage;if(typeof m.title==="string"&&["success","error","warning","info"].includes(m.kind)&&(response.ok||m.kind==="error"||m.kind==="warning"))report({kind:m.kind,title:m.title,description:typeof m.description==="string"?m.description:undefined})}catch{/* Invalid metadata is never treated as success. */}}
  if (!response.ok) {
    report({kind:response.status===409?"warning":"error",title:response.status>=500?"Action non confirmée":response.status===401||response.status===403?"Accès refusé":"Action refusée",description:response.status>=500?"Vérifiez l’état enregistré avant de réessayer.":"Consultez le détail de l’action dans la page."});
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof payload.error === "string"
        ? payload.error
        : "La requête a échoué.";
    throw new Error(message);
  }
  report({kind:"info",title:"Réponse du serveur reçue",description:"Le résultat détaillé est disponible dans la page."});
  return payload;
  } catch (cause) {
    report({kind:"warning",title:"Résultat non confirmé",description:"Vérifiez l’état de l’action avant de la relancer."});
    if (controller.signal.aborted && !init.signal?.aborted) throw new Error("Le serveur met trop de temps à répondre. Réessayez dans quelques instants.");
    throw cause;
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", relayAbort);
  }
}
