import {responsibleMemberFor,ownsSubject} from "@/lib/staff-account";
import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canAccessProductionModule } from "@/lib/production";
import { hasBusinessRole } from "@/lib/types";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  );
}

export async function GET(
  request: Request,
  { params }: { params: { conductorId: string } },
) {
  const authorization = await authorizeProduction(request, ["writing", "timeline", "presenter"]);
  if ("response" in authorization) return authorization.response;
  if (!UUID.test(params.conductorId)) {
    return NextResponse.json({ error: "Ce conducteur est introuvable." }, { status: 404 });
  }

  const { data: conductor, error: conductorError } = await authorization.client
    .from("production_conductors")
    .select("id, name, air_date, created_at, updated_at, show_id, workflow_state, planned_start, planned_duration_seconds, edition_theme, presenter_name, opening_text, closing_text")
    .eq("id", params.conductorId)
    .is("archived_at", null)
    .maybeSingle();
  if (conductorError) {
    return NextResponse.json({ error: conductorError.message }, { status: 500 });
  }
  if (!conductor) {
    return NextResponse.json({ error: "Ce conducteur est introuvable." }, { status: 404 });
  }

  const { data: subjects, error: subjectsError } = await authorization.client
    .from("production_subjects")
    .select(
      "id, conductor_id, title, angle, show_name, subject_type, jri_id, editorial_event_id, workflow_state, delivered_at, broadcast_at, duration_seconds, guest_names, script, studio_notes, camera_source, presenter_ready, position, created_at, updated_at, live_state, actual_started_at, actual_ended_at, actual_duration_seconds, block_id, block_title, responsible_member_id, responsible_name, booked_speaker_ids, hidden_at",
    )
    .eq("conductor_id", params.conductorId)
    .is("archived_at", null)
    .order("position")
    .order("created_at");
  if (subjectsError) {
    return NextResponse.json({ error: subjectsError.message }, { status: 500 });
  }

  const rows = subjects ?? [];
  const canReviewAll = authorization.appRole === "admin" ||
    hasBusinessRole(authorization.roleMetiers, "president_directeur_general") ||
    hasBusinessRole(authorization.roleMetiers, "directeur_information") ||
    hasBusinessRole(authorization.roleMetiers, "redacteur_en_chef") ||
    hasBusinessRole(authorization.roleMetiers, "chef_edition");
  const isReporter = (hasBusinessRole(authorization.roleMetiers, "journaliste") ||
    hasBusinessRole(authorization.roleMetiers, "correspondant")) && (!canAccessProductionModule(authorization.appRole,authorization.roleMetiers,"presenter",authorization.deniedModules) || authorization.presentedIds?.includes(params.conductorId)===false);
  if(!isReporter && authorization.presentedIds?.includes(params.conductorId)===false)return NextResponse.json({error:"Édition non attribuée."},{status:403});
  const member=isReporter&&!canReviewAll?await responsibleMemberFor(authorization).catch(()=>undefined):null;
  if(member===undefined)return NextResponse.json({error:"Liaison du personnel indisponible."},{status:503});
  const visibleRows =
    isReporter && !canReviewAll
      ? rows.filter(subject=>ownsSubject(subject,authorization.userId,member))
      : rows;
  if (
    isReporter &&
    !canReviewAll &&
    visibleRows.length === 0
  ) {
    return NextResponse.json({ error: "Ce conducteur ne contient aucun sujet qui vous est affecté." }, { status: 404 });
  }
  const jriIds = Array.from(
    new Set(visibleRows.flatMap((subject) => (subject.jri_id ? [subject.jri_id] : []))),
  );
  const eventIds = Array.from(
    new Set(visibleRows.flatMap((subject) => (subject.editorial_event_id ? [subject.editorial_event_id] : []))),
  );
  const subjectIds = visibleRows.map((subject) => subject.id);
  const [eventsResult, liveEventsResult] = await Promise.all([
    eventIds.length
      ? authorization.client.from("editorial_events").select("id, title").in("id", eventIds)
      : Promise.resolve({ data: [], error: null }),
    subjectIds.length
      ? authorization.client.from("production_live_events").select("id, subject_id, action, from_state, to_state, occurred_at, actual_duration_seconds, note, actor_id").in("subject_id", subjectIds).order("occurred_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (eventsResult.error) {
    return NextResponse.json({ error: eventsResult.error.message }, { status: 500 });
  }
  if (liveEventsResult.error) return NextResponse.json({ error: liveEventsResult.error.message }, { status: 500 });
  const liveEvents = liveEventsResult.data ?? [];
  const profileIds = Array.from(new Set([
    ...jriIds,
    ...liveEvents.flatMap((entry) => entry.actor_id ? [entry.actor_id] : []),
  ]));
  const profilesResult = profileIds.length
    ? await authorization.client.from("profiles").select("id, nom").in("id", profileIds)
    : { data: [], error: null };
  if (profilesResult.error) return NextResponse.json({ error: profilesResult.error.message }, { status: 500 });
  const namesById = new Map(
    ((profilesResult.data ?? []) as { id: string; nom: string }[]).map((profile) => [profile.id, profile.nom]),
  );
  const eventNamesById = new Map(
    ((eventsResult.data ?? []) as { id: string; title: string }[]).map((event) => [event.id, event.title]),
  );

  return NextResponse.json({
    conductor,
    serverNow:Date.now(),
    subjects: visibleRows.map((subject) => ({
      ...subject,
      jri_name: subject.responsible_name || (subject.jri_id ? namesById.get(subject.jri_id) ?? null : null),
      editorial_event_title: subject.editorial_event_id
        ? eventNamesById.get(subject.editorial_event_id) ?? null
        : null,
    })),
    liveEvents: liveEvents.map((event) => ({
      ...event,
      actor_name: event.actor_id ? namesById.get(event.actor_id) ?? null : null,
    })),
  });
}

export async function PATCH(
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
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => key !== "name" && key !== "airDate") ||
    (body.name !== undefined &&
      (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120)) ||
    (body.airDate !== undefined && !isIsoDate(body.airDate)) ||
    (body.name === undefined && body.airDate === undefined)
  ) {
    return NextResponse.json({ error: "Les informations du conducteur sont invalides." }, { status: 400 });
  }

  const changes: { name?: string; air_date?: string; updated_at: string } = {
    updated_at: new Date().toISOString(),
  };
  if (body.name !== undefined) changes.name = (body.name as string).trim();
  if (body.airDate !== undefined) changes.air_date = body.airDate as string;
  const { data, error } = await authorization.client
    .from("production_conductors")
    .update(changes)
    .eq("id", params.conductorId)
    .is("archived_at", null)
    .select("id, name, air_date, created_at, updated_at, show_id, workflow_state, planned_start, planned_duration_seconds, edition_theme, presenter_name, opening_text, closing_text")
    .maybeSingle();
  if (error) {
    return NextResponse.json(
      {
        error:
          error.code === "23505"
            ? "Un conducteur portant ce nom existe déjà pour cette date."
            : error.message,
      },
      { status: error.code === "23505" ? 409 : 500 },
    );
  }
  if (!data) return NextResponse.json({ error: "Ce conducteur est introuvable." }, { status: 404 });
  return NextResponse.json({ conductor: data });
}

export async function DELETE(
  request: Request,
  { params }: { params: { conductorId: string } },
) {
  const authorization = await authorizeProduction(request, "writing");
  if ("response" in authorization) return authorization.response;
  if (!UUID.test(params.conductorId)) {
    return NextResponse.json({ error: "Ce conducteur est introuvable." }, { status: 404 });
  }

  const { data, error } = await authorization.client
    .from("production_conductors")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", params.conductorId)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Ce conducteur est introuvable." }, { status: 404 });
  return NextResponse.json({ archived: true });
}
