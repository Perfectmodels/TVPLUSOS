import {withActionFeedback} from "@/lib/server-action-feedback";
import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { isSubjectType } from "@/lib/production";
import {assignmentError} from "@/lib/sequence-assignments";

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

async function handlePOST(
  request: Request,
  { params }: { params: { conductorId: string } },
) {
  const authorization = await authorizeProduction(request, "writing");
  if ("response" in authorization) return authorization.response;
  if (!UUID.test(params.conductorId)) {
    return NextResponse.json({ error: "Ce conducteur est introuvable." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  const allowedKeys = new Set([
    "title",
    "angle",
    "showName",
    "subjectType",
    "jriId",
    "durationSeconds",
    "guestNames",
    "script",
    "studioNotes",
    "editorialEventId",
    "cameraSource",
    "blockTitle",
    "blockId","responsibleMemberId","speakerIds",
  ]);
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !allowedKeys.has(key)) ||
    (body.blockTitle!==undefined&&(typeof body.blockTitle!=="string"||body.blockTitle.length>120)) ||
    (body.blockId!==undefined&&body.blockId!==null&&(typeof body.blockId!=="string"||!/^[a-z0-9-]{1,64}$/i.test(body.blockId))) ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 180 ||
    typeof body.angle !== "string" ||
    body.angle.length > 1000 ||
    typeof body.showName !== "string" ||
    body.showName.length > 120 ||
    !isSubjectType(body.subjectType) ||
    (body.jriId !== null && body.jriId !== undefined &&
      (typeof body.jriId !== "string" || !UUID.test(body.jriId))) ||
    (body.editorialEventId !== null && body.editorialEventId !== undefined &&
      (typeof body.editorialEventId !== "string" || !UUID.test(body.editorialEventId))) ||
    (body.cameraSource !== undefined && (typeof body.cameraSource !== "string" || body.cameraSource.length > 120)) ||
    (body.durationSeconds !== undefined &&
      (!Number.isInteger(body.durationSeconds) ||
        (body.durationSeconds as number) < 1 ||
        (body.durationSeconds as number) > 86400)) ||
    (body.script !== undefined &&
      (typeof body.script !== "string" || body.script.length > 12000)) ||
    (body.studioNotes !== undefined &&
      (typeof body.studioNotes !== "string" || body.studioNotes.length > 4000))
  ) {
    return NextResponse.json({ error: "Les informations du sujet sont invalides." }, { status: 400 });
  }
  const assignment=assignmentError(body.title,body.subjectType,body.responsibleMemberId,body.speakerIds??[]);
  if(assignment)return NextResponse.json({error:assignment},{status:400});
  const guestNames = body.guestNames === undefined ? [] : parseGuests(body.guestNames);
  if (guestNames === null) {
    return NextResponse.json({ error: "La liste des invités est invalide." }, { status: 400 });
  }

  const { data: conductor, error: conductorError } = await authorization.client
    .from("production_conductors")
    .select("id")
    .eq("id", params.conductorId)
    .is("archived_at", null)
    .maybeSingle();
  if (conductorError) {
    return NextResponse.json({ error: conductorError.message }, { status: 500 });
  }
  if (!conductor) {
    return NextResponse.json({ error: "Ce conducteur est introuvable." }, { status: 404 });
  }

  let editorialEventTitle: string | null = null;
  if (typeof body.editorialEventId === "string") {
    const { data: editorialEvent, error } = await authorization.client
      .from("editorial_events")
      .select("id, title")
      .eq("id", body.editorialEventId)
      .in("status", ["valide", "actif", "en_suivi"])
      .is("archived_at", null)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!editorialEvent) {
      return NextResponse.json({ error: "L’événement doit être validé avant d’être rattaché à un sujet." }, { status: 400 });
    }
    editorialEventTitle = editorialEvent.title;
  }

  let jriName: string | null = null;
  if (typeof body.jriId === "string") {
    const { data: jri, error } = await authorization.client
      .from("profiles")
      .select("id, nom")
      .eq("id", body.jriId)
      .contains("role_metiers", ["journaliste"])
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!jri) {
      return NextResponse.json(
        { error: "Le JRI sélectionné n’a pas le métier Journaliste." },
        { status: 400 },
      );
    }
    jriName = jri.nom;
  }

  const { data: lastSubject, error: orderError } = await authorization.client
    .from("production_subjects")
    .select("position")
    .eq("conductor_id", params.conductorId)
    .is("archived_at", null)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (orderError) return NextResponse.json({ error: orderError.message }, { status: 500 });

  const { data, error } = await authorization.client
    .from("production_subjects")
    .insert({
      conductor_id: params.conductorId,
      block_title: typeof body.blockTitle==="string"?body.blockTitle.trim():"",
      block_id: typeof body.blockId==="string"?body.blockId:null,
      title: body.title.trim(),
      angle: body.angle.trim(),
      show_name: body.showName.trim(),
      subject_type: body.subjectType,
      responsible_member_id:typeof body.responsibleMemberId==="string"?body.responsibleMemberId:null,
      booked_speaker_ids:body.speakerIds??[],
      jri_id: typeof body.jriId === "string" ? body.jriId : null,
      duration_seconds: typeof body.durationSeconds === "number" ? body.durationSeconds : 180,
      guest_names: guestNames,
      script: typeof body.script === "string" ? body.script : "",
      studio_notes: typeof body.studioNotes === "string" ? body.studioNotes : "",
      camera_source: typeof body.cameraSource === "string" ? body.cameraSource.trim() : "",
      editorial_event_id: typeof body.editorialEventId === "string" ? body.editorialEventId : null,
      position: (lastSubject?.position ?? -1) + 1,
      created_by: authorization.userId,
      updated_by: authorization.userId,
    })
    .select(
      "id, conductor_id, title, angle, show_name, subject_type, jri_id, editorial_event_id, workflow_state, delivered_at, broadcast_at, duration_seconds, guest_names, script, studio_notes, camera_source, presenter_ready, position, created_at, updated_at, live_state, actual_started_at, actual_ended_at, actual_duration_seconds, block_id, block_title, responsible_member_id, responsible_name, booked_speaker_ids",
    )
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: error.code==="23514"||error.code==="23503"?400:500 });
  return NextResponse.json({ subject: { ...data, jri_name: data.responsible_name||jriName, editorial_event_title: editorialEventTitle } }, { status: 201 });
}

export const POST=withActionFeedback(handlePOST,()=>"Séquence ajoutée");
