import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { isEnumValue, MISSION_PRIORITIES, MISSION_STATUSES } from "@/lib/governance";
import {readKind,requiresResponsible} from "@/lib/rundown";
import {isSubjectType} from "@/lib/production";
import { notifyUsers } from "@/lib/notifications";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateTime(value: unknown) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "editorial",["tasks","writing","timeline"]);
  if ("response" in authorization) return authorization.response;
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La création et l’affectation de missions sont réservées à la direction éditoriale." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["decisionId", "eventId", "subjectId", "title", "description", "location", "priority", "assignedTo", "startsAt", "dueAt"].includes(key)) ||
    (body.decisionId !== undefined && body.decisionId !== null && (typeof body.decisionId !== "string" || !UUID.test(body.decisionId))) ||
    (body.eventId !== undefined && body.eventId !== null && (typeof body.eventId !== "string" || !UUID.test(body.eventId))) ||
    (body.subjectId !== undefined && body.subjectId !== null && (typeof body.subjectId !== "string" || !UUID.test(body.subjectId))) ||
    typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 180 ||
    (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 4000)) ||
    (body.location !== undefined && (typeof body.location !== "string" || body.location.length > 180)) ||
    (body.priority !== undefined && !isEnumValue(MISSION_PRIORITIES, body.priority)) ||
    (body.assignedTo !== undefined && body.assignedTo !== null && (typeof body.assignedTo !== "string" || !UUID.test(body.assignedTo))) ||
    (body.startsAt !== undefined && body.startsAt !== null && !isDateTime(body.startsAt)) ||
    (body.dueAt !== undefined && body.dueAt !== null && !isDateTime(body.dueAt))
  ) {
    return NextResponse.json({ error: "Les informations de la mission sont invalides." }, { status: 400 });
  }

  let eventId = typeof body.eventId === "string" ? body.eventId : null;
  if (typeof body.decisionId === "string") {
    const { data: decision, error } = await authorization.client
      .from("editorial_decisions")
      .select("id, event_id, status")
      .eq("id", body.decisionId)
      .is("archived_at", null)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!decision) return NextResponse.json({ error: "La décision associée est introuvable." }, { status: 404 });
    if (decision.status === "annulee") return NextResponse.json({ error: "Une décision annulée ne peut pas devenir une mission." }, { status: 409 });
    if (eventId && decision.event_id && eventId !== decision.event_id) {
      return NextResponse.json({ error: "La mission et la décision doivent concerner le même événement." }, { status: 400 });
    }
    eventId = eventId ?? decision.event_id;
    const { data: existingMission, error: missionError } = await authorization.client
      .from("editorial_missions")
      .select("id")
      .eq("decision_id", decision.id)
      .is("archived_at", null)
      .maybeSingle();
    if (missionError) return NextResponse.json({ error: missionError.message }, { status: 500 });
    if (existingMission) return NextResponse.json({ error: "Cette décision possède déjà une mission." }, { status: 409 });
  }
  if (eventId) {
    const { data: event, error } = await authorization.client
      .from("editorial_events")
      .select("id")
      .eq("id", eventId)
      .is("archived_at", null)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!event) return NextResponse.json({ error: "L’événement associé est introuvable." }, { status: 404 });
  }
  if (typeof body.subjectId === "string") {
    const { data: subject, error } = await authorization.client
      .from("production_subjects")
      .select("id, title, subject_type, editorial_event_id, conductor_id, responsible_member_id")
      .eq("id", body.subjectId)
      .is("archived_at", null)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!subject) return NextResponse.json({ error: "Le sujet associé est introuvable." }, { status: 404 });
    if (eventId && subject.editorial_event_id && eventId !== subject.editorial_event_id) {
      return NextResponse.json({ error: "La mission et le sujet doivent concerner le même événement." }, { status: 400 });
    }
    if(!isSubjectType(subject.subject_type)||!requiresResponsible(readKind(subject.title,subject.subject_type)))return NextResponse.json({error:"Seuls les reportages et duplex peuvent être associés à cette mission."},{status:400});
    const edition=await authorization.client.from("production_conductors").select("id").eq("id",subject.conductor_id).is("archived_at",null).not("workflow_state","in","(clos,archive)").maybeSingle();
    if(edition.error||!edition.data)return NextResponse.json({error:"Édition associée indisponible."},{status:409});
    if(subject.responsible_member_id&&typeof body.assignedTo==="string"){
      const link=await authorization.client.from("staff_account_links").select("account_id").eq("member_id",subject.responsible_member_id).maybeSingle();
      if(link.error)return NextResponse.json({error:"Liaison du responsable indisponible."},{status:503});
      if(link.data&&link.data.account_id!==body.assignedTo)return NextResponse.json({error:"La mission doit être affectée au responsable associé à cette séquence, ou laissée à affecter."},{status:409});
    }
    eventId = eventId ?? subject.editorial_event_id;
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

  const assignedTo = typeof body.assignedTo === "string" ? body.assignedTo : null;
  const { data: mission, error } = await authorization.client
    .from("editorial_missions")
    .insert({
      decision_id: typeof body.decisionId === "string" ? body.decisionId : null,
      event_id: eventId,
      subject_id: typeof body.subjectId === "string" ? body.subjectId : null,
      title: body.title.trim(),
      description: typeof body.description === "string" ? body.description.trim() : "",
      location: typeof body.location === "string" ? body.location.trim() : "",
      priority: isEnumValue(MISSION_PRIORITIES, body.priority) ? body.priority : "normale",
      status: assignedTo ? "affectee" : "a_affecter",
      assigned_to: assignedTo,
      starts_at: typeof body.startsAt === "string" ? body.startsAt : null,
      due_at: typeof body.dueAt === "string" ? body.dueAt : null,
      created_by: authorization.userId,
      updated_by: authorization.userId,
    })
    .select("id, decision_id, event_id, subject_id, title, description, location, priority, status, assigned_to, starts_at, due_at, created_at, updated_at")
    .single();
  if (error) return NextResponse.json({ error: error.code === "23505" ? "Cette décision possède déjà une mission." : error.message }, { status: error.code === "23505" ? 409 : 500 });

  if (assignedTo) {
    await notifyUsers(
      authorization.client,
      [assignedTo],
      authorization.userId,
      "mission",
      "mission",
      mission.id,
      `Nouvelle mission : ${mission.title}`,
      typeof body.dueAt === "string" ? `Échéance : ${body.dueAt}` : "Une mission vous a été affectée.",
    );
  }

  return NextResponse.json({ mission }, { status: 201 });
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
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["missionId", "status", "assignedTo", "dueAt", "description"].includes(key)) ||
    typeof body.missionId !== "string" || !UUID.test(body.missionId) ||
    (body.status !== undefined && !isEnumValue(MISSION_STATUSES, body.status)) ||
    (body.assignedTo !== undefined && body.assignedTo !== null && (typeof body.assignedTo !== "string" || !UUID.test(body.assignedTo))) ||
    (body.dueAt !== undefined && body.dueAt !== null && !isDateTime(body.dueAt)) ||
    (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 4000)) ||
    !["status", "assignedTo", "dueAt", "description"].some((field) => body[field] !== undefined)
  ) {
    return NextResponse.json({ error: "Les modifications de la mission sont invalides." }, { status: 400 });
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
  const { data: current, error: currentError } = await authorization.client
    .from("editorial_missions")
    .select("id, title, status, assigned_to, updated_at, subject_id")
    .eq("id", body.missionId)
    .is("archived_at", null)
    .maybeSingle();
  if (currentError) return NextResponse.json({ error: currentError.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "Cette mission est introuvable." }, { status: 404 });
  const manager = canManageEditorial(authorization.appRole, authorization.roleMetiers);
  if (!manager && Object.keys(body).some((key) => key !== "missionId" && key !== "status")) {
    return NextResponse.json({ error: "Vous pouvez uniquement actualiser le statut de votre mission." }, { status: 403 });
  }
  if (!manager && current.assigned_to !== authorization.userId) {
    return NextResponse.json({ error: "Cette mission ne vous est pas affectée." }, { status: 403 });
  }
  const changes: Record<string, unknown> = { updated_by: authorization.userId };
  if (body.status !== undefined) {
    if (!manager) {
      const transitions: Record<string, readonly string[]> = {
        affectee: ["acceptee", "refusee"],
        acceptee: ["en_cours", "bloquee"],
        en_cours: ["bloquee", "livree"],
        bloquee: ["en_cours"],
        a_corriger: ["livree"],
      };
      if (!transitions[current.status]?.includes(body.status)) {
        return NextResponse.json({ error: "Cette transition de mission n’est pas autorisée." }, { status: 409 });
      }
    }
    changes.status = body.status;
  }
  if (current.subject_id && typeof body.assignedTo==="string") {
    const s=await authorization.client.from("production_subjects").select("responsible_member_id").eq("id",current.subject_id).maybeSingle();
    if(s.error)return NextResponse.json({error:"Responsable de la séquence indisponible."},{status:503});
    if(s.data?.responsible_member_id){
      const l=await authorization.client.from("staff_account_links").select("account_id").eq("member_id",s.data.responsible_member_id).maybeSingle();
      if(l.error)return NextResponse.json({error:"Liaison du responsable indisponible."},{status:503});
      if(l.data&&l.data.account_id!==body.assignedTo)return NextResponse.json({error:"Affectez la mission au responsable associé à la séquence."},{status:409});
    }
  }
  if (body.assignedTo !== undefined) {
    changes.assigned_to = body.assignedTo;
    if(body.assignedTo!==current.assigned_to&&body.status===undefined)changes.status=body.assignedTo?"affectee":"a_affecter";
  }
  if (body.dueAt !== undefined) changes.due_at = body.dueAt;
  if (body.description !== undefined) changes.description = body.description.trim();
  const { data, error } = await authorization.client
    .from("editorial_missions")
    .update(changes)
    .eq("id", body.missionId)
    .eq("status",current.status)
    .eq("updated_at",current.updated_at)
    .is("archived_at", null)
    .select("id, decision_id, event_id, subject_id, title, description, location, priority, status, assigned_to, starts_at, due_at, created_at, updated_at")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "La mission a été modifiée. Actualisez la liste." }, { status: 409 });
  if (typeof body.assignedTo === "string" && body.assignedTo !== current.assigned_to) {
    await notifyUsers(authorization.client, [body.assignedTo], authorization.userId, "mission", "mission", data.id, `Mission affectée : ${data.title}`, "Une mission vous a été affectée.");
  }
  return NextResponse.json({ mission: data });
}
