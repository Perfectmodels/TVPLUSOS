import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { CONFERENCE_STATUSES, CONFERENCE_TYPES, isEnumValue } from "@/lib/governance";
import { notifyUsers } from "@/lib/notifications";
import { isConferenceJournalist } from "@/lib/conference-journalists";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ATTENDANCE = ["invite", "confirme", "present", "absent", "excuse"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "editorial",["tasks"]);
  if ("response" in authorization) return authorization.response;
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La planification des conférences est réservée à la direction éditoriale." }, { status: 403 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["title", "conferenceType", "startsAt", "description", "moderatorId", "participantIds", "eventIds"].includes(key)) ||
    typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 180 ||
    !isEnumValue(CONFERENCE_TYPES, body.conferenceType) || !isIsoTimestamp(body.startsAt) ||
    (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 4000)) ||
    (body.moderatorId !== undefined && body.moderatorId !== null && (typeof body.moderatorId !== "string" || !UUID.test(body.moderatorId))) ||
    (body.participantIds !== undefined && (!Array.isArray(body.participantIds) || body.participantIds.length > 100 || !body.participantIds.every((id) => typeof id === "string" && UUID.test(id)))) ||
    (body.eventIds !== undefined && (!Array.isArray(body.eventIds) || body.eventIds.length > 100 || !body.eventIds.every((id) => typeof id === "string" && UUID.test(id))))
  ) {
    return NextResponse.json({ error: "Les informations de la conférence sont invalides." }, { status: 400 });
  }

  const participantIds = Array.from(new Set((body.participantIds ?? []) as string[]));
  const eventIds = Array.from(new Set((body.eventIds ?? []) as string[]));
  const moderatorId = typeof body.moderatorId === "string" ? body.moderatorId : authorization.userId;
  const conferenceParticipantIds = Array.from(new Set([...participantIds, moderatorId]));
  // General editorial meetings include active JRI by default.
  if (body.conferenceType === "generale") {
    const roster = await authorization.client.from("profiles")
      .select("id,role_metier,role_metiers").neq("role","en_attente")
      .or("role_metier.in.(journaliste,correspondant),role_metiers.ov.{journaliste,correspondant}");
    if (roster.error) return NextResponse.json({ error: "Liste des JRI indisponible." }, { status: 503 });
    for (const profile of roster.data ?? []) {
      if (isConferenceJournalist(profile.role_metiers, profile.role_metier) && !conferenceParticipantIds.includes(profile.id)) conferenceParticipantIds.push(profile.id);
    }
  }
  const userIds = conferenceParticipantIds;
  const { data: profiles, error: profileError } = await authorization.client
    .from("profiles")
    .select("id")
    .in("id", userIds)
    .neq("role", "en_attente");
  if (profileError) return NextResponse.json({ error: profileError.message }, { status: 500 });
  if ((profiles ?? []).length !== userIds.length) {
    return NextResponse.json({ error: "Le modérateur ou un participant n’a pas de compte actif." }, { status: 400 });
  }
  if (eventIds.length) {
    const { data: events, error } = await authorization.client
      .from("editorial_events")
      .select("id")
      .in("id", eventIds)
      .is("archived_at", null);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if ((events ?? []).length !== eventIds.length) {
      return NextResponse.json({ error: "Un ou plusieurs événements de l’ordre du jour sont indisponibles." }, { status: 400 });
    }
  }

  const { data: conference, error } = await authorization.client
    .from("editorial_conferences")
    .insert({
      title: body.title.trim(),
      conference_type: body.conferenceType,
      starts_at: body.startsAt,
      description: typeof body.description === "string" ? body.description.trim() : "",
      moderator_id: moderatorId,
      created_by: authorization.userId,
      updated_by: authorization.userId,
    })
    .select("id, title, conference_type, starts_at, description, status, moderator_id, created_at, updated_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const relationWrites = await Promise.all([
    conferenceParticipantIds.length
      ? authorization.client.from("editorial_conference_participants").insert(
          conferenceParticipantIds.map((profileId) => ({ conference_id: conference.id, profile_id: profileId })),
        )
      : Promise.resolve({ error: null }),
    eventIds.length
      ? authorization.client.from("editorial_conference_events").insert(
          eventIds.map((eventId, position) => ({ conference_id: conference.id, event_id: eventId, position })),
        )
      : Promise.resolve({ error: null }),
  ]);
  const relationError = relationWrites.find((result) => result.error)?.error;
  if (relationError) {
    await authorization.client
      .from("editorial_conferences")
      .update({ archived_at: new Date().toISOString(), updated_by: authorization.userId })
      .eq("id", conference.id);
    return NextResponse.json({ error: `La conférence a été créée, mais les liens n’ont pas pu être enregistrés : ${relationError.message}` }, { status: 500 });
  }

  await notifyUsers(
    authorization.client,
    conferenceParticipantIds,
    authorization.userId,
    "conference",
    "conference",
    conference.id,
    `Invitation à une conférence : ${conference.title}`,
    new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Libreville" }).format(new Date(conference.starts_at)),
  );

  return NextResponse.json({ conference }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authorization = await authorizeProduction(request, "editorial",["tasks"]);
  if ("response" in authorization) return authorization.response;
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La gestion des conférences est réservée à la direction éditoriale." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body) || Object.keys(body).some((key) => !["conferenceId", "status", "profileId", "attendance", "addJournalists","minutes","aiAssisted","expectedUpdatedAt","addEventId","agendaNote"].includes(key))) {
    return NextResponse.json({ error: "Les informations de mise à jour sont invalides." }, { status: 400 });
  }

  // Minutes are a separately validated record; never overwrite the preparation description.
  if (body.minutes !== undefined || body.expectedUpdatedAt !== undefined || body.aiAssisted !== undefined) {
    if (Object.keys(body).some(key => !["conferenceId","minutes","aiAssisted","expectedUpdatedAt"].includes(key)) ||
        typeof body.conferenceId !== "string" || !UUID.test(body.conferenceId) ||
        typeof body.minutes !== "string" || !body.minutes.trim() || body.minutes.length > 12000 ||
        typeof body.aiAssisted !== "boolean" || !isIsoTimestamp(body.expectedUpdatedAt)) {
      return NextResponse.json({ error: "Compte rendu ou version invalide." }, { status: 400 });
    }
    const {data,error}=await authorization.client.from("editorial_conferences")
      .update({minutes_text:body.minutes.trim(),minutes_validated_at:new Date().toISOString(),minutes_validated_by:authorization.userId,minutes_ai_assisted:body.aiAssisted,updated_by:authorization.userId})
      .eq("id",body.conferenceId).eq("updated_at",body.expectedUpdatedAt)
      .is("archived_at",null).in("status",["ouverte","en_cours","cloturee"])
      .select("id,minutes_text,minutes_validated_at,minutes_validated_by,minutes_ai_assisted,updated_at").maybeSingle();
    if(error)return NextResponse.json({error:"Impossible d’enregistrer le compte rendu."},{status:500});
    if(!data)return NextResponse.json({error:"Conférence modifiée ou non ouverte. Actualisez avant de valider."},{status:409});
    return NextResponse.json({conference:data});
  }
  if (body.addEventId !== undefined || body.agendaNote !== undefined) {
    if(Object.keys(body).some(key=>!["conferenceId","addEventId","agendaNote"].includes(key)) ||
      typeof body.conferenceId!=="string"||!UUID.test(body.conferenceId)||typeof body.addEventId!=="string"||!UUID.test(body.addEventId)||
      (body.agendaNote!==undefined&&(typeof body.agendaNote!=="string"||body.agendaNote.length>1000)))return NextResponse.json({error:"Sujet d’ordre du jour invalide."},{status:400});
    const [conference,event,existing]=await Promise.all([
      authorization.client.from("editorial_conferences").select("id,status").eq("id",body.conferenceId).is("archived_at",null).maybeSingle(),
      authorization.client.from("editorial_events").select("id").eq("id",body.addEventId).is("archived_at",null).maybeSingle(),
      authorization.client.from("editorial_conference_events").select("event_id,position").eq("conference_id",body.conferenceId).order("position",{ascending:false}).limit(100)
    ]);
    if(conference.error||event.error||existing.error)return NextResponse.json({error:"Ordre du jour indisponible."},{status:503});
    if(!conference.data||!["planifiee","ouverte","en_cours"].includes(conference.data.status))return NextResponse.json({error:"Cette conférence ne peut plus recevoir de sujets."},{status:409});
    if(!event.data)return NextResponse.json({error:"Événement indisponible."},{status:404});
    if((existing.data??[]).some(e=>e.event_id===body.addEventId))return NextResponse.json({error:"Ce sujet est déjà inscrit."},{status:409});
    if((existing.data??[]).length>=100)return NextResponse.json({error:"L’ordre du jour est complet."},{status:409});
    const {data,error}=await authorization.client.from("editorial_conference_events").insert({conference_id:body.conferenceId,event_id:body.addEventId,agenda_note:typeof body.agendaNote==="string"?body.agendaNote.trim():"",position:(existing.data?.[0]?.position??-1)+1}).select("conference_id,event_id,position,agenda_note").single();
    if(error)return NextResponse.json({error:"Sujet non enregistré ; actualisez l’ordre du jour."},{status:error.code==="23505"?409:500});
    return NextResponse.json({agendaItem:data});
  }
  if (body.addJournalists !== undefined) {
    if (body.addJournalists !== true || Object.keys(body).some(key => !["conferenceId","addJournalists"].includes(key)) ||
        typeof body.conferenceId !== "string" || !UUID.test(body.conferenceId)) {
      return NextResponse.json({ error: "Conférence invalide." }, { status: 400 });
    }
    const conferenceId = body.conferenceId;
    const conference = await authorization.client.from("editorial_conferences")
      .select("id,status").eq("id",conferenceId).is("archived_at",null).maybeSingle();
    if (conference.error) return NextResponse.json({ error: "Conférence indisponible." }, { status: 503 });
    if (!conference.data || !["planifiee","ouverte","en_cours"].includes(conference.data.status)) {
      return NextResponse.json({ error: "Cette conférence ne peut plus recevoir de participants." }, { status: 409 });
    }
    const roster = await authorization.client.from("profiles").select("id,role_metier,role_metiers")
      .neq("role","en_attente").or("role_metier.in.(journaliste,correspondant),role_metiers.ov.{journaliste,correspondant}");
    if (roster.error) return NextResponse.json({ error: "Liste des JRI indisponible." }, { status: 503 });
    const ids = (roster.data ?? []).filter(p => isConferenceJournalist(p.role_metiers,p.role_metier)).map(p => p.id);
    if (!ids.length) return NextResponse.json({ added: 0 });
    const added = await authorization.client.from("editorial_conference_participants")
      .upsert(ids.map(profileId => ({ conference_id:conferenceId, profile_id:profileId, attendance:"invite" })),
        { onConflict:"conference_id,profile_id", ignoreDuplicates:true }).select("profile_id");
    if (added.error) return NextResponse.json({ error: "Impossible d’inscrire les JRI." }, { status: 500 });
    return NextResponse.json({ added: added.data?.length ?? 0 });
  }

  if (body.profileId !== undefined || body.attendance !== undefined) {
    if (
      typeof body.conferenceId !== "string" || !UUID.test(body.conferenceId) ||
      typeof body.profileId !== "string" || !UUID.test(body.profileId) ||
      typeof body.attendance !== "string" || !ATTENDANCE.includes(body.attendance as typeof ATTENDANCE[number])
    ) {
      return NextResponse.json({ error: "La présence du participant est invalide." }, { status: 400 });
    }
    const { data, error } = await authorization.client
      .from("editorial_conference_participants")
      .update({ attendance: body.attendance })
      .eq("conference_id", body.conferenceId)
      .eq("profile_id", body.profileId)
      .select("conference_id, profile_id, attendance")
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: "Ce participant n’est pas inscrit à la conférence." }, { status: 404 });
    return NextResponse.json({ participant: data });
  }

  if (typeof body.conferenceId !== "string" || !UUID.test(body.conferenceId) || !isEnumValue(CONFERENCE_STATUSES, body.status)) {
    return NextResponse.json({ error: "Le statut de la conférence est invalide." }, { status: 400 });
  }
  const { data, error } = await authorization.client
    .from("editorial_conferences")
    .update({ status: body.status, updated_by: authorization.userId, ...(body.status === "archivee" ? { archived_at: new Date().toISOString() } : {}) })
    .eq("id", body.conferenceId)
    .is("archived_at", null)
    .select("id, title, conference_type, starts_at, description, status, moderator_id, created_at, updated_at")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Cette conférence est introuvable." }, { status: 404 });
  return NextResponse.json({ conference: data });
}

