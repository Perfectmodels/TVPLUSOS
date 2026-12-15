import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { DECISION_STATUSES, DECISION_TYPES, isEnumValue } from "@/lib/governance";
import { notifyUsers } from "@/lib/notifications";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateTime(value: unknown) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "editorial",["tasks"]);
  if ("response" in authorization) return authorization.response;
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La formalisation des décisions est réservée à la direction éditoriale." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["conferenceId", "eventId", "watchItemId", "decisionType", "rationale", "assignedTo", "dueAt"].includes(key)) ||
    (body.conferenceId !== undefined && body.conferenceId !== null && (typeof body.conferenceId !== "string" || !UUID.test(body.conferenceId))) ||
    (body.eventId !== undefined && body.eventId !== null && (typeof body.eventId !== "string" || !UUID.test(body.eventId))) ||
    (body.watchItemId !== undefined && body.watchItemId !== null && (typeof body.watchItemId !== "string" || !UUID.test(body.watchItemId))) ||
    (!body.eventId && !body.watchItemId) ||
    !isEnumValue(DECISION_TYPES, body.decisionType) ||
    (body.rationale !== undefined && (typeof body.rationale !== "string" || body.rationale.length > 3000)) ||
    (body.assignedTo !== undefined && body.assignedTo !== null && (typeof body.assignedTo !== "string" || !UUID.test(body.assignedTo))) ||
    (body.dueAt !== undefined && body.dueAt !== null && !isDateTime(body.dueAt))
  ) {
    return NextResponse.json({ error: "Les informations de la décision éditoriale sont invalides." }, { status: 400 });
  }

  if (typeof body.conferenceId === "string") {
    const { data: conference, error } = await authorization.client
      .from("editorial_conferences")
      .select("id")
      .eq("id", body.conferenceId)
      .is("archived_at", null)
      .not("status", "in", '("cloturee","annulee","archivee")')
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!conference) return NextResponse.json({ error: "La conférence n’est pas ouverte aux décisions." }, { status: 400 });
  }
  if (typeof body.eventId === "string") {
    const { data: editorialEvent, error } = await authorization.client
      .from("editorial_events")
      .select("id")
      .eq("id", body.eventId)
      .is("archived_at", null)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!editorialEvent) return NextResponse.json({ error: "L’événement associé est introuvable." }, { status: 404 });
  }
  if (typeof body.conferenceId === "string" && typeof body.eventId === "string") {
    const { data: agendaItem, error } = await authorization.client
      .from("editorial_conference_events")
      .select("event_id")
      .eq("conference_id", body.conferenceId)
      .eq("event_id", body.eventId)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!agendaItem) {
      return NextResponse.json({ error: "L’événement doit figurer à l’ordre du jour de cette conférence." }, { status: 400 });
    }
  }
  if (typeof body.watchItemId === "string") {
    const { data: watchItem, error } = await authorization.client
      .from("editorial_watch_items")
      .select("id")
      .eq("id", body.watchItemId)
      .is("archived_at", null)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!watchItem) return NextResponse.json({ error: "L’élément de veille associé est introuvable." }, { status: 404 });
  }
  if (typeof body.assignedTo === "string") {
    const { data: profile, error } = await authorization.client
      .from("profiles")
      .select("id")
      .eq("id", body.assignedTo)
      .neq("role", "en_attente")
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!profile) return NextResponse.json({ error: "La personne affectée n’a pas de compte actif." }, { status: 400 });
  }

  const { data, error } = await authorization.client
    .from("editorial_decisions")
    .insert({
      conference_id: typeof body.conferenceId === "string" ? body.conferenceId : null,
      event_id: typeof body.eventId === "string" ? body.eventId : null,
      watch_item_id: typeof body.watchItemId === "string" ? body.watchItemId : null,
      decision_type: body.decisionType,
      rationale: typeof body.rationale === "string" ? body.rationale.trim() : "",
      assigned_to: typeof body.assignedTo === "string" ? body.assignedTo : null,
      due_at: typeof body.dueAt === "string" ? body.dueAt : null,
      created_by: authorization.userId,
      updated_by: authorization.userId,
    })
    .select("id, conference_id, event_id, watch_item_id, decision_type, rationale, status, assigned_to, due_at, created_at, updated_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (typeof data.assigned_to === "string") {
    await notifyUsers(
      authorization.client,
      [data.assigned_to],
      authorization.userId,
      "decision",
      "decision",
      data.id,
      "Nouvelle décision éditoriale affectée",
      `${DECISION_TYPES.find((item) => item.value === data.decision_type)?.label ?? data.decision_type}${body.dueAt ? ` · Échéance : ${body.dueAt}` : ""}`,
    );
  }
  return NextResponse.json({ decision: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authorization = await authorizeProduction(request, "editorial",["tasks"]);
  if ("response" in authorization) return authorization.response;
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La mise à jour des décisions est réservée à la direction éditoriale." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["decisionId", "status", "assignedTo", "dueAt", "rationale"].includes(key)) ||
    typeof body.decisionId !== "string" || !UUID.test(body.decisionId) ||
    (body.status !== undefined && !isEnumValue(DECISION_STATUSES, body.status)) ||
    (body.assignedTo !== undefined && body.assignedTo !== null && (typeof body.assignedTo !== "string" || !UUID.test(body.assignedTo))) ||
    (body.dueAt !== undefined && body.dueAt !== null && !isDateTime(body.dueAt)) ||
    (body.rationale !== undefined && (typeof body.rationale !== "string" || body.rationale.length > 3000)) ||
    !["status", "assignedTo", "dueAt", "rationale"].some((field) => body[field] !== undefined)
  ) {
    return NextResponse.json({ error: "Les modifications de la décision sont invalides." }, { status: 400 });
  }
  if (typeof body.assignedTo === "string") {
    const { data: profile, error } = await authorization.client
      .from("profiles")
      .select("id")
      .eq("id", body.assignedTo)
      .neq("role", "en_attente")
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!profile) return NextResponse.json({ error: "La personne affectée n’a pas de compte actif." }, { status: 400 });
  }
  const changes: Record<string, unknown> = { updated_by: authorization.userId };
  if (body.status !== undefined) changes.status = body.status;
  if (body.assignedTo !== undefined) changes.assigned_to = body.assignedTo;
  if (body.dueAt !== undefined) changes.due_at = body.dueAt;
  if (body.rationale !== undefined) changes.rationale = body.rationale.trim();
  const { data, error } = await authorization.client
    .from("editorial_decisions")
    .update(changes)
    .eq("id", body.decisionId)
    .is("archived_at", null)
    .select("id, conference_id, event_id, watch_item_id, decision_type, rationale, status, assigned_to, due_at, created_at, updated_at")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Cette décision est introuvable." }, { status: 404 });
  return NextResponse.json({ decision: data });
}
