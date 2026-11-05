import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial, isOneOf, EVENT_STATUSES } from "@/lib/editorial";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRIORITIES = ["normale", "importante", "urgente", "critique"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "editorial");
  if ("response" in authorization) return authorization.response;

  const { data, error } = await authorization.client
    .from("editorial_events")
    .select("id, title, priority, status, updated_at")
    .in("status", ["valide", "actif", "en_suivi"])
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ events: data ?? [] });
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "editorial");
  if ("response" in authorization) return authorization.response;
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La création d’événements est réservée à la direction éditoriale." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["title", "description", "country", "location", "priority", "watchItemIds"].includes(key)) ||
    typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 200 ||
    (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 4000)) ||
    (body.country !== undefined && (typeof body.country !== "string" || body.country.length > 100)) ||
    (body.location !== undefined && (typeof body.location !== "string" || body.location.length > 180)) ||
    (body.priority !== undefined && (typeof body.priority !== "string" || !PRIORITIES.includes(body.priority))) ||
    (body.watchItemIds !== undefined && (!Array.isArray(body.watchItemIds) || body.watchItemIds.length > 50 || !body.watchItemIds.every((id) => typeof id === "string" && UUID.test(id))))
  ) {
    return NextResponse.json({ error: "Les informations de l’événement sont invalides." }, { status: 400 });
  }

  const { data, error } = await authorization.client.rpc("create_editorial_event", {
    p_title: body.title.trim(),
    p_description: typeof body.description === "string" ? body.description.trim() : "",
    p_country: typeof body.country === "string" ? body.country.trim() : "",
    p_location: typeof body.location === "string" ? body.location.trim() : "",
    p_priority: typeof body.priority === "string" ? body.priority : "normale",
    p_watch_item_ids: Array.from(new Set((body.watchItemIds ?? []) as string[])),
    p_actor: authorization.userId,
  });
  if (error) {
    const status = error.code === "23514" ? 409 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
  if (!isRecord(data) || typeof data.id !== "string") {
    return NextResponse.json({ error: "Le serveur n’a pas confirmé la création de l’événement." }, { status: 500 });
  }
  return NextResponse.json({ event: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authorization = await authorizeProduction(request, "editorial");
  if ("response" in authorization) return authorization.response;
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La mise à jour des événements est réservée à la direction éditoriale." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["eventId", "status", "priority"].includes(key)) ||
    typeof body.eventId !== "string" || !UUID.test(body.eventId) ||
    (body.status !== undefined && !isOneOf(EVENT_STATUSES, body.status)) ||
    (body.priority !== undefined && (typeof body.priority !== "string" || !PRIORITIES.includes(body.priority))) ||
    (body.status === undefined && body.priority === undefined)
  ) {
    return NextResponse.json({ error: "Les informations de mise à jour de l’événement sont invalides." }, { status: 400 });
  }

  const changes: Record<string, unknown> = { updated_by: authorization.userId };
  if (body.status !== undefined) changes.status = body.status;
  if (body.priority !== undefined) changes.priority = body.priority;
  if (body.status === "archive") changes.archived_at = new Date().toISOString();
  const { data, error } = await authorization.client
    .from("editorial_events")
    .update(changes)
    .eq("id", body.eventId)
    .is("archived_at", null)
    .select("id, title, description, country, location, priority, status, created_at, updated_at")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Cet événement est introuvable." }, { status: 404 });

  await authorization.client.from("editorial_activity").insert({
    actor_id: authorization.userId,
    entity_type: "event",
    entity_id: data.id,
    action: body.status === "archive" ? "archive" : "update",
    summary: `Mise à jour de l’événement : ${data.title}`,
  });
  return NextResponse.json({ event: data });
}
