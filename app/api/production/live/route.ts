import {withActionFeedback} from "@/lib/server-action-feedback";
import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canControlLive } from "@/lib/production";
import { hasBusinessRole } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LIVE_ACTIONS = ["pret", "demarrer", "terminer", "sauter", "reinitialiser"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function handlePOST(request: Request) {
  const authorization = await authorizeProduction(request, "timeline",["presenter"]);
  if ("response" in authorization) return authorization.response;
  if (!canControlLive(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "Le contrôle du direct est réservé à la direction éditoriale et à la réalisation." }, { status: 403 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["conductorId", "subjectId", "action", "note"].includes(key)) ||
    typeof body.conductorId !== "string" || !UUID.test(body.conductorId) ||
    typeof body.subjectId !== "string" || !UUID.test(body.subjectId) ||
    typeof body.action !== "string" || !LIVE_ACTIONS.includes(body.action as typeof LIVE_ACTIONS[number]) ||
    (body.note !== undefined && (typeof body.note !== "string" || body.note.length > 1000))
  ) {
    return NextResponse.json({ error: "Les informations de contrôle du direct sont invalides." }, { status: 400 });
  }
  if (body.action === "reinitialiser" && authorization.appRole !== "admin" &&
    !hasBusinessRole(authorization.roleMetiers, "directeur_information") &&
    !hasBusinessRole(authorization.roleMetiers, "redacteur_en_chef") &&
    !hasBusinessRole(authorization.roleMetiers, "chef_edition")) {
    return NextResponse.json({ error: "La réinitialisation d’une séquence est réservée à la direction éditoriale." }, { status: 403 });
  }

  const { data: subject, error: subjectError } = await authorization.client
    .from("production_subjects")
    .select("id, conductor_id")
    .eq("id", body.subjectId)
    .eq("conductor_id", body.conductorId)
    .is("archived_at", null)
    .maybeSingle();
  if (subjectError) return NextResponse.json({ error: subjectError.message }, { status: 500 });
  if (!subject) return NextResponse.json({ error: "La séquence n’appartient pas à ce conducteur actif." }, { status: 404 });

  const { data, error } = await authorization.client.rpc("advance_production_live_state", {
    p_subject_id: body.subjectId,
    p_action: body.action,
    p_actor: authorization.userId,
    p_note: typeof body.note === "string" ? body.note.trim() : "",
  });
  if (error) {
    const status = error.code === "P0002" ? 404 : error.code === "23514" ? 409 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
  if (!isRecord(data) || typeof data.id !== "string" || typeof data.live_state !== "string") {
    return NextResponse.json({ error: "Le serveur n’a pas confirmé l’état de la séquence." }, { status: 500 });
  }
  return NextResponse.json({ subject: data });
}

export const POST=withActionFeedback(handlePOST,b=>({pret:"Séquence prête",demarrer:"Top antenne confirmé",terminer:"Séquence terminée",sauter:"Séquence sautée",reinitialiser:"Séquence réinitialisée"} as Record<string,string>)[String(b.action)]??"État de la séquence enregistré");
