import {withActionFeedback} from "@/lib/server-action-feedback";
import {responsibleMemberFor,ownsSubject} from "@/lib/staff-account";
import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { isSubjectType, isSubjectWorkflow } from "@/lib/production";
import {assignmentError} from "@/lib/sequence-assignments";
import {readKind} from "@/lib/rundown";
import { hasBusinessRole } from "@/lib/types";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseGuests(value: unknown): string[] | null {
  if (
    !Array.isArray(value) ||
    value.length > 10 ||
    !value.every((guest) => typeof guest === "string" && guest.trim().length <= 120)
  ) {
    return null;
  }
  return value.map((guest) => guest.trim()).filter(Boolean);
}

function isIsoTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

async function handlePATCH(
  request: Request,
  { params }: { params: { subjectId: string } },
) {
  const authorization = await authorizeProduction(request, ["writing", "timeline", "presenter"]);
  if ("response" in authorization) return authorization.response;
  if (!UUID.test(params.subjectId)) {
    return NextResponse.json({ error: "Ce sujet est introuvable." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body) || !Object.keys(body).length) {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }

  const isEditor =
    authorization.appRole === "admin" ||
    hasBusinessRole(authorization.roleMetiers, "directeur_information") ||
    hasBusinessRole(authorization.roleMetiers, "redacteur_en_chef") ||
    hasBusinessRole(authorization.roleMetiers, "chef_edition");
  const isPresenter = hasBusinessRole(authorization.roleMetiers, "presentateur") && !isEditor;
  const isRealisator = hasBusinessRole(authorization.roleMetiers, "realisateur") && !isEditor;
  const isJournalist = (hasBusinessRole(authorization.roleMetiers, "journaliste") || hasBusinessRole(authorization.roleMetiers, "correspondant")) && !isEditor;
  const allowedKeys = new Set<string>();
  if (isEditor) {
    [
          "title",
          "angle",
          "showName",
          "editorialEventId",
          "subjectType",
          "jriId",
          "workflowState",
          "broadcastAt",
          "durationSeconds",
          "guestNames",
          "script",
          "studioNotes",
          "presenterReady",
          "position", "cameraSource", "blockTitle", "blockId", "responsibleMemberId", "speakerIds",
    ].forEach((key) => allowedKeys.add(key));
  }
  if (isPresenter) {
    ["script", "studioNotes", "presenterReady"].forEach((key) => allowedKeys.add(key));
  }
  if (isRealisator) {
    ["studioNotes", "cameraSource"].forEach((key) => allowedKeys.add(key));
  }
  if (isJournalist) {
    ["angle", "workflowState"].forEach((key) => allowedKeys.add(key));
  }
  if (isEditor||isPresenter) allowedKeys.add("expectedUpdatedAt");
  if (body.expectedUpdatedAt !== undefined && (!isIsoTimestamp(body.expectedUpdatedAt)||!["script","studioNotes"].some(key=>key in body))) return NextResponse.json({error:"Version du texte invalide."},{status:400});
  if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
    return NextResponse.json(
      { error: "Vous ne pouvez pas modifier ces champs dans votre espace." },
      { status: 403 },
    );
  }

  const { data: current, error: currentError } = await authorization.client
    .from("production_subjects")
    .select("id, conductor_id, jri_id, workflow_state,title,subject_type,responsible_member_id,booked_speaker_ids,updated_at")
    .eq("id", params.subjectId)
    .is("archived_at", null)
    .maybeSingle();
  if (currentError) return NextResponse.json({ error: currentError.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "Ce sujet est introuvable." }, { status: 404 });
  // A multi-role presenter may edit scripts on any visible sequence, while reporter-only fields still require assignment.
  const requiresAssignment=authorization.presentedIds?.includes(current.conductor_id)===false || isJournalist&&(!(isPresenter||isRealisator)||"angle" in body||"workflowState" in body);
  const member=requiresAssignment?await responsibleMemberFor(authorization).catch(()=>undefined):null;
  if(member===undefined)return NextResponse.json({error:"Liaison du personnel indisponible."},{status:503});
  if (requiresAssignment && !ownsSubject(current,authorization.userId,member)) {
    return NextResponse.json({ error: "Ce sujet ne vous est pas affecté." }, { status: 403 });
  }

  const changes: Record<string, unknown> = {
    updated_by: authorization.userId,
    updated_at: new Date().toISOString(),
  };
  const textFields: Record<string, { column: string; max: number; required?: boolean }> = {
    blockTitle: {column:"block_title",max:120},
    title: { column: "title", max: 180, required: true },
    angle: { column: "angle", max: 1000 },
    showName: { column: "show_name", max: 120 },
    script: { column: "script", max: 12000 },
    studioNotes: { column: "studio_notes", max: 4000 },
    cameraSource: { column: "camera_source", max: 120 },
  };
  for (const [field, config] of Object.entries(textFields)) {
    if (body[field] === undefined) continue;
    if (
      typeof body[field] !== "string" ||
      body[field].length > config.max ||
      (config.required && !body[field].trim())
    ) {
      return NextResponse.json({ error: `Le champ ${field} est invalide.` }, { status: 400 });
    }
    changes[config.column] = body[field].trim();
  }

  if (body.subjectType !== undefined) {
    if (!isSubjectType(body.subjectType)) {
      return NextResponse.json({ error: "Le type de sujet est invalide." }, { status: 400 });
    }
    changes.subject_type = body.subjectType;
  }
  if (body.editorialEventId !== undefined) {
    if (body.editorialEventId !== null && (typeof body.editorialEventId !== "string" || !UUID.test(body.editorialEventId))) {
      return NextResponse.json({ error: "L’événement éditorial sélectionné est invalide." }, { status: 400 });
    }
    if (typeof body.editorialEventId === "string") {
      const { data: editorialEvent, error } = await authorization.client
        .from("editorial_events")
        .select("id")
        .eq("id", body.editorialEventId)
        .in("status", ["valide", "actif", "en_suivi"])
        .is("archived_at", null)
        .maybeSingle();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (!editorialEvent) {
        return NextResponse.json({ error: "L’événement doit être validé avant d’être rattaché à un sujet." }, { status: 400 });
      }
    }
    changes.editorial_event_id = body.editorialEventId;
  }
  if (body.workflowState !== undefined) {
    if (!isSubjectWorkflow(body.workflowState)) {
      return NextResponse.json({ error: "L’étape de workflow est invalide." }, { status: 400 });
    }
    // Advance one stage at a time; editorial managers may also move a subject back for corrections.
    const stages = ["a_ecrire", "en_redaction", "terrain", "montage", "validation", "livre", "diffuse"];
    const from = stages.indexOf(current.workflow_state);
    const to = stages.indexOf(body.workflowState);
    if (from < 0 || to < 0 || (!isEditor && to !== from + 1) || (isEditor && to > from + 1)) {
      return NextResponse.json(
        { error: "La transition demandée est invalide : avancez à l’étape suivante." },
        { status: 409 },
      );
    }
    if (isJournalist && ["validation", "livre", "diffuse"].includes(body.workflowState)) {
      return NextResponse.json(
        { error: "La validation et la diffusion sont réservées à la rédaction." },
        { status: 403 },
      );
    }
    changes.workflow_state = body.workflowState;
  }
  if (body.jriId !== undefined) {
    if (body.jriId !== null && (typeof body.jriId !== "string" || !UUID.test(body.jriId))) {
      return NextResponse.json({ error: "Le JRI sélectionné est invalide." }, { status: 400 });
    }
    if (typeof body.jriId === "string") {
      const { data: jri, error } = await authorization.client
        .from("profiles")
        .select("id")
        .eq("id", body.jriId)
        .contains("role_metiers", ["journaliste"])
        .maybeSingle();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (!jri) {
        return NextResponse.json({ error: "Le JRI sélectionné est invalide." }, { status: 400 });
      }
    }
    changes.jri_id = body.jriId;
  }
  const nextTitle=typeof changes.title==="string"?changes.title:current.title;
  const nextType=isSubjectType(changes.subject_type)?changes.subject_type:current.subject_type;
  const nextStaff=body.responsibleMemberId!==undefined?body.responsibleMemberId:current.responsible_member_id;
  const nextSpeakers=body.speakerIds!==undefined?body.speakerIds:current.booked_speaker_ids;
  // Legacy sequences remain readable; require completion when their editorial identity or assignments are edited.
  if(isEditor&&["title","subjectType","responsibleMemberId","speakerIds","jriId","guestNames"].some(k=>k in body)){
    const invalid=assignmentError(nextTitle,nextType,nextStaff,nextSpeakers);
    if(invalid)return NextResponse.json({error:invalid},{status:400});
  }
  if(body.responsibleMemberId!==undefined)changes.responsible_member_id=body.responsibleMemberId;
  if(body.speakerIds!==undefined)changes.booked_speaker_ids=body.speakerIds;
  if (body.broadcastAt !== undefined) {
    if (body.broadcastAt !== null && !isIsoTimestamp(body.broadcastAt)) {
      return NextResponse.json({ error: "L’heure de diffusion est invalide." }, { status: 400 });
    }
    changes.broadcast_at = body.broadcastAt;
  }
  if (body.durationSeconds !== undefined) {
    if (
      !Number.isInteger(body.durationSeconds) ||
      (body.durationSeconds as number) < 1 ||
      (body.durationSeconds as number) > 86400
    ) {
      return NextResponse.json({ error: "La durée du sujet est invalide." }, { status: 400 });
    }
    changes.duration_seconds = body.durationSeconds;
  }
  if (body.guestNames !== undefined) {
    const guests = parseGuests(body.guestNames);
    if (!guests) return NextResponse.json({ error: "La liste des invités est invalide." }, { status: 400 });
    if(readKind(nextTitle,nextType)!=="Débat"||body.speakerIds===undefined)changes.guest_names = guests;
  }
  if (body.presenterReady !== undefined) {
    if (typeof body.presenterReady !== "boolean") {
      return NextResponse.json({ error: "Le statut de préparation plateau est invalide." }, { status: 400 });
    }
    changes.presenter_ready = body.presenterReady;
  }
  if(body.blockId!==undefined){if(body.blockId!==null&&(typeof body.blockId!=="string"||!/^[a-z0-9-]{1,64}$/i.test(body.blockId)))return NextResponse.json({error:"Bloc invalide."},{status:400});changes.block_id=body.blockId;}
  if (body.position !== undefined) {
    if (!Number.isInteger(body.position) || (body.position as number) < 0) {
      return NextResponse.json({ error: "La position dans le conducteur est invalide." }, { status: 400 });
    }
    changes.position = body.position;
  }

  let write=authorization.client.from("production_subjects").update(changes);
  if(typeof body.expectedUpdatedAt==="string")write=write.eq("updated_at",body.expectedUpdatedAt);
  if(requiresAssignment)write=current.responsible_member_id?write.eq("responsible_member_id",current.responsible_member_id):write.is("responsible_member_id",null).eq("jri_id",authorization.userId);
  const { data, error } = await write
    .eq("id", params.subjectId)
    .eq("workflow_state", current.workflow_state)
    .is("archived_at", null)
    .select(
      "id, conductor_id, title, angle, show_name, subject_type, jri_id, editorial_event_id, workflow_state, delivered_at, broadcast_at, duration_seconds, guest_names, script, studio_notes, camera_source, presenter_ready, position, created_at, updated_at, live_state, actual_started_at, actual_ended_at, actual_duration_seconds, block_id, block_title, responsible_member_id, responsible_name, booked_speaker_ids",
    )
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: error.code==="23514"||error.code==="23503"?400:500 });
  if (!data) return NextResponse.json({ error: "Le sujet a été modifié entre-temps. Rechargez-le avant de poursuivre.", code: "CONCURRENT_UPDATE" }, { status: 409 });

  let jriName: string | null = null;
  if (data.jri_id) {
    const { data: jri, error: jriError } = await authorization.client
      .from("profiles")
      .select("nom")
      .eq("id", data.jri_id)
      .maybeSingle();
    if (jriError) {
      return NextResponse.json(
        { error: `Sujet modifié, mais le nom du JRI n’a pas pu être lu : ${jriError.message}` },
        { status: 500 },
      );
    }
    jriName = jri?.nom ?? null;
  }
  let editorialEventTitle: string | null = null;
  if (data.editorial_event_id) {
    const { data: editorialEvent, error: editorialEventError } = await authorization.client
      .from("editorial_events")
      .select("title")
      .eq("id", data.editorial_event_id)
      .maybeSingle();
    if (editorialEventError) {
      return NextResponse.json(
        { error: `Sujet modifié, mais l’événement n’a pas pu être lu : ${editorialEventError.message}` },
        { status: 500 },
      );
    }
    editorialEventTitle = editorialEvent?.title ?? null;
  }
  return NextResponse.json({ subject: { ...data, jri_name: data.responsible_name||jriName, editorial_event_title: editorialEventTitle } });
}

async function handleDELETE(
  request: Request,
  { params }: { params: { subjectId: string } },
) {
  const authorization = await authorizeProduction(request, "writing");
  if ("response" in authorization) return authorization.response;
  if (!UUID.test(params.subjectId)) {
    return NextResponse.json({ error: "Ce sujet est introuvable." }, { status: 404 });
  }

  const { data, error } = await authorization.client
    .from("production_subjects")
    .update({ archived_at: new Date().toISOString(), updated_by: authorization.userId })
    .eq("id", params.subjectId)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Ce sujet est introuvable." }, { status: 404 });
  return NextResponse.json({ archived: true });
}

export const PATCH=withActionFeedback(handlePATCH,()=>"Séquence enregistrée");

export const DELETE=withActionFeedback(handleDELETE,()=>"Séquence archivée");
