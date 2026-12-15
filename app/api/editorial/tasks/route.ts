import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { isEnumValue, TASK_STATUSES } from "@/lib/governance";
import { notifyUsers } from "@/lib/notifications";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateTime(value: unknown) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request,"tasks");
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente" || (authorization.appRole !== "admin" && !authorization.roleMetiers.length)) {
    return NextResponse.json({ error: "Aucun métier actif n’est associé à ce compte." }, { status: 403 });
  }
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La création des tâches est réservée à la direction éditoriale." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["missionId", "title", "description", "assignedTo", "dueAt"].includes(key)) ||
    typeof body.missionId !== "string" || !UUID.test(body.missionId) ||
    typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 180 ||
    (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 2000)) ||
    (body.assignedTo !== undefined && body.assignedTo !== null && (typeof body.assignedTo !== "string" || !UUID.test(body.assignedTo))) ||
    (body.dueAt !== undefined && body.dueAt !== null && !isDateTime(body.dueAt))
  ) {
    return NextResponse.json({ error: "Les informations de la tâche sont invalides." }, { status: 400 });
  }

  const { data: mission, error: missionError } = await authorization.client
    .from("editorial_missions")
    .select("id, assigned_to")
    .eq("id", body.missionId)
    .is("archived_at", null)
    .maybeSingle();
  if (missionError) return NextResponse.json({ error: missionError.message }, { status: 500 });
  if (!mission) return NextResponse.json({ error: "La mission associée est introuvable." }, { status: 404 });

  const assignedTo = typeof body.assignedTo === "string" ? body.assignedTo : mission.assigned_to;
  if (assignedTo) {
    const { data: profile, error } = await authorization.client
      .from("profiles")
      .select("id")
      .eq("id", assignedTo)
      .neq("role", "en_attente")
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!profile) return NextResponse.json({ error: "La personne affectée n’a pas de compte actif." }, { status: 400 });
  }

  const { data, error } = await authorization.client
    .from("editorial_tasks")
    .insert({
      mission_id: body.missionId,
      title: body.title.trim(),
      description: typeof body.description === "string" ? body.description.trim() : "",
      assigned_to: assignedTo,
      due_at: typeof body.dueAt === "string" ? body.dueAt : null,
      created_by: authorization.userId,
      updated_by: authorization.userId,
    })
    .select("id, mission_id, title, description, status, assigned_to, due_at, created_at, updated_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (assignedTo) {
    await notifyUsers(authorization.client, [assignedTo], authorization.userId, "task", "task", data.id, `Nouvelle tâche : ${data.title}`, "Une tâche vous a été affectée.");
  }
  return NextResponse.json({ task: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authorization = await authorizeProduction(request,"tasks");
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente" || (authorization.appRole !== "admin" && !authorization.roleMetiers.length)) {
    return NextResponse.json({ error: "Aucun métier actif n’est associé à ce compte." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body) || Object.keys(body).some((key) => !["taskId", "status", "assignedTo", "dueAt", "description"].includes(key)) || typeof body.taskId !== "string" || !UUID.test(body.taskId)) {
    return NextResponse.json({ error: "Les modifications de la tâche sont invalides." }, { status: 400 });
  }

  const manager = canManageEditorial(authorization.appRole, authorization.roleMetiers);
  if (!manager && Object.keys(body).some((key) => key !== "taskId" && key !== "status")) {
    return NextResponse.json({ error: "Vous pouvez uniquement actualiser le statut de votre tâche." }, { status: 403 });
  }
  if (
    (body.status !== undefined && !isEnumValue(TASK_STATUSES, body.status)) ||
    (body.assignedTo !== undefined && body.assignedTo !== null && (typeof body.assignedTo !== "string" || !UUID.test(body.assignedTo))) ||
    (body.dueAt !== undefined && body.dueAt !== null && !isDateTime(body.dueAt)) ||
    (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 2000)) ||
    !["status", "assignedTo", "dueAt", "description"].some((field) => body[field] !== undefined)
  ) {
    return NextResponse.json({ error: "Les modifications de la tâche sont invalides." }, { status: 400 });
  }

  const { data: current, error: currentError } = await authorization.client
    .from("editorial_tasks")
    .select("id, title, status, assigned_to")
    .eq("id", body.taskId)
    .is("archived_at", null)
    .maybeSingle();
  if (currentError) return NextResponse.json({ error: currentError.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "Cette tâche est introuvable." }, { status: 404 });
  if (!manager && current.assigned_to !== authorization.userId) {
    return NextResponse.json({ error: "Cette tâche ne vous est pas affectée." }, { status: 403 });
  }
  if (body.status !== undefined && !manager) {
    const transitions: Record<string, readonly string[]> = {
      a_faire: ["en_cours", "bloquee", "terminee"],
      en_cours: ["a_faire", "bloquee", "terminee"],
      bloquee: ["en_cours", "a_faire"],
      terminee: ["en_cours"],
    };
    if (!transitions[current.status]?.includes(body.status as string)) {
      return NextResponse.json({ error: "Cette transition de tâche n’est pas autorisée." }, { status: 409 });
    }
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
  if (body.description !== undefined) changes.description = body.description.trim();
  const { data, error } = await authorization.client
    .from("editorial_tasks")
    .update(changes)
    .eq("id", body.taskId)
    .is("archived_at", null)
    .select("id, mission_id, title, description, status, assigned_to, due_at, created_at, updated_at")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Cette tâche est introuvable." }, { status: 404 });
  if (typeof body.assignedTo === "string" && body.assignedTo !== current.assigned_to) {
    await notifyUsers(authorization.client, [body.assignedTo], authorization.userId, "task", "task", data.id, `Tâche affectée : ${data.title}`, "Une tâche vous a été affectée.");
  }
  return NextResponse.json({ task: data });
}
