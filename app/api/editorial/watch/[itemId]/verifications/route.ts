import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial, isOneOf, VERIFICATION_OUTCOMES } from "@/lib/editorial";
import { hasBusinessRole } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(
  request: Request,
  { params }: { params: { itemId: string } },
) {
  const authorization = await authorizeProduction(request, "editorial");
  if ("response" in authorization) return authorization.response;
  if (hasBusinessRole(authorization.roleMetiers, "community_manager") &&
    !hasBusinessRole(authorization.roleMetiers, "journaliste") &&
    !hasBusinessRole(authorization.roleMetiers, "directeur_information") &&
    !hasBusinessRole(authorization.roleMetiers, "redacteur_en_chef") &&
    !hasBusinessRole(authorization.roleMetiers, "chef_edition")) {
    return NextResponse.json({ error: "La vérification est réservée aux équipes éditoriales." }, { status: 403 });
  }
  if (!UUID.test(params.itemId)) {
    return NextResponse.json({ error: "Cet élément de veille est introuvable." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["method", "outcome", "notes", "evidenceUrl"].includes(key)) ||
    typeof body.method !== "string" || !body.method.trim() || body.method.trim().length > 100 ||
    !isOneOf(VERIFICATION_OUTCOMES, body.outcome) ||
    (body.notes !== undefined && (typeof body.notes !== "string" || body.notes.length > 4000)) ||
    (body.evidenceUrl !== undefined && (typeof body.evidenceUrl !== "string" || body.evidenceUrl.length > 2048))
  ) {
    return NextResponse.json({ error: "Les informations de vérification sont invalides." }, { status: 400 });
  }
  if (typeof body.evidenceUrl === "string" && body.evidenceUrl) {
    try {
      const url = new URL(body.evidenceUrl);
      if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error();
    } catch {
      return NextResponse.json({ error: "La référence doit être une URL HTTP ou HTTPS." }, { status: 400 });
    }
  }

  const { data: item, error: itemError } = await authorization.client
    .from("editorial_watch_items")
    .select("id, title, status, created_by")
    .eq("id", params.itemId)
    .is("archived_at", null)
    .maybeSingle();
  if (itemError) return NextResponse.json({ error: itemError.message }, { status: 500 });
  if (!item) return NextResponse.json({ error: "Cet élément de veille est introuvable." }, { status: 404 });
  if (
    !canManageEditorial(authorization.appRole, authorization.roleMetiers) &&
    item.created_by !== authorization.userId
  ) {
    return NextResponse.json({ error: "Vous ne pouvez vérifier que vos propres éléments de veille." }, { status: 403 });
  }

  const { data: verification, error } = await authorization.client
    .from("editorial_verifications")
    .insert({
      watch_item_id: item.id,
      method: body.method.trim(),
      outcome: body.outcome,
      notes: typeof body.notes === "string" ? body.notes.trim() : "",
      evidence_url: typeof body.evidenceUrl === "string" ? body.evidenceUrl.trim() : "",
      verified_by: authorization.userId,
    })
    .select("id, watch_item_id, method, outcome, notes, evidence_url, verified_by, created_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (item.status === "nouveau" || item.status === "a_examiner") {
    const { error: updateError } = await authorization.client
      .from("editorial_watch_items")
      .update({ status: "en_verification", updated_by: authorization.userId })
      .eq("id", item.id)
      .is("archived_at", null);
    if (updateError) {
      return NextResponse.json(
        { error: `La vérification a été enregistrée, mais le statut n’a pas pu être actualisé : ${updateError.message}` },
        { status: 500 },
      );
    }
  }

  await authorization.client.from("editorial_activity").insert({
    actor_id: authorization.userId,
    entity_type: "verification",
    entity_id: verification.id,
    action: "verify",
    summary: `Vérification de « ${item.title} » : ${body.outcome}`,
  });
  return NextResponse.json({ verification }, { status: 201 });
}
