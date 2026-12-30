import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { hasBusinessRole } from "@/lib/types";

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request,"tasks",["editorial","writing","timeline","archives"]);
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente" || (authorization.appRole !== "admin" && !authorization.roleMetiers.length)) {
    return NextResponse.json({ error: "Aucun métier actif n’est associé à ce compte." }, { status: 403 });
  }

  const [conferencesResult, decisionsResult, missionsResult, tasksResult, eventsResult, watchItemsResult, profilesResult] = await Promise.all([
    authorization.client
      .from("editorial_conferences")
      .select("id, title, conference_type, starts_at, description, status, moderator_id, created_at, updated_at, minutes_text, minutes_validated_at, minutes_validated_by, minutes_ai_assisted")
      .is("archived_at", null)
      .order("starts_at", { ascending: false })
      .limit(50),
    authorization.client
      .from("editorial_decisions")
      .select("id, conference_id, event_id, watch_item_id, decision_type, rationale, status, assigned_to, due_at, created_at, updated_at, created_by")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(100),
    authorization.client
      .from("editorial_missions")
      .select("id, decision_id, event_id, subject_id, title, description, location, priority, status, assigned_to, starts_at, due_at, created_at, updated_at")
      .is("archived_at", null)
      .order("due_at", { ascending: true, nullsFirst: false })
      .limit(100),
    authorization.client
      .from("editorial_tasks")
      .select("id, mission_id, title, description, status, assigned_to, due_at, created_at, updated_at")
      .is("archived_at", null)
      .order("due_at", { ascending: true, nullsFirst: false })
      .limit(200),
    authorization.client
      .from("editorial_events")
      .select("id, title, country, priority, status")
      .is("archived_at", null)
      .order("updated_at", { ascending: false })
      .limit(100),
    authorization.client
      .from("editorial_watch_items")
      .select("id, title, country, status, urgency")
      .is("archived_at", null)
      .order("detected_at", { ascending: false })
      .limit(100),
    authorization.client
      .from("profiles")
      .select("id, nom, role_metier, role_metiers, role")
      .neq("role", "en_attente")
      .order("nom")
      .limit(500),
  ]);

  const firstError = conferencesResult.error ?? decisionsResult.error ?? missionsResult.error ?? tasksResult.error ?? eventsResult.error ?? watchItemsResult.error ?? profilesResult.error;
  if (firstError) return NextResponse.json({ error: firstError.message }, { status: 500 });

  const conferences = conferencesResult.data ?? [];
  const decisions = decisionsResult.data ?? [];
  const conferenceIds = conferences.map((conference) => conference.id);
  const decisionIds = decisions.map((decision) => decision.id);
  const [participantsResult, conferenceEventsResult, missionDecisionResult] = await Promise.all([
    conferenceIds.length
      ? authorization.client
          .from("editorial_conference_participants")
          .select("*")
          .in("conference_id", conferenceIds)
      : Promise.resolve({ data: [], error: null }),
    conferenceIds.length
      ? authorization.client
          .from("editorial_conference_events")
          .select("conference_id, event_id, agenda_note, position, editorial_events(id,title)")
          .in("conference_id", conferenceIds)
          .order("position")
      : Promise.resolve({ data: [], error: null }),
    decisionIds.length
      ? authorization.client
          .from("editorial_missions")
          .select("id, decision_id")
          .in("decision_id", decisionIds)
          .is("archived_at", null)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const relationError = participantsResult.error ?? conferenceEventsResult.error ?? missionDecisionResult.error;
  if (relationError) return NextResponse.json({ error: relationError.message }, { status: 500 });

  const profileMap = new Map(
    ((profilesResult.data ?? []) as { id: string; nom: string; role_metier: string | null; role_metiers: string[]; role: string }[])
      .map((profile) => [profile.id, profile]),
  );
  const eventMap = new Map((eventsResult.data ?? []).map((event) => [event.id, event]));
  const participantMap = new Map<string, { id: string; nom: string; attendance: string; present_at: string|null }[]>();
  for (const participant of participantsResult.data ?? []) {
    const profile = profileMap.get(participant.profile_id);
    if (!profile) continue;
    const rows = participantMap.get(participant.conference_id) ?? [];
    rows.push({ id: profile.id, nom: profile.nom, attendance: participant.attendance, present_at: participant.present_at??null });
    participantMap.set(participant.conference_id, rows);
  }
  const eventMapByConference = new Map<string, { id: string; title: string; agenda_note: string; position: number }[]>();
  for (const relation of conferenceEventsResult.data ?? []) {
    const joined = (relation as unknown as {editorial_events?:{id:string;title:string}|{id:string;title:string}[]}).editorial_events;
    const event = eventMap.get(relation.event_id) || (Array.isArray(joined)?joined[0]:joined);
    if (!event) continue;
    const rows = eventMapByConference.get(relation.conference_id) ?? [];
    rows.push({ id: event.id, title: event.title, agenda_note: relation.agenda_note, position: relation.position });
    eventMapByConference.set(relation.conference_id, rows);
  }
  const missionByDecision = new Map(
    (missionDecisionResult.data ?? []).flatMap((mission) =>
      mission.decision_id ? [[mission.decision_id, mission.id] as const] : [],
    ),
  );

  const users = (profilesResult.data ?? []).map((profile) => ({
    id: profile.id,
    nom: profile.nom,
    roleMetier: profile.role_metier,
    roleMetiers: profile.role_metiers,
    role: profile.role,
  }));
  const namesById = new Map(users.map((user) => [user.id, user.nom]));
  const manager = canManageEditorial(authorization.appRole, authorization.roleMetiers);
  const canViewAll = manager || hasBusinessRole(authorization.roleMetiers, "president_directeur_general");
  const visibleMissions = canViewAll
    ? missionsResult.data ?? []
    : (missionsResult.data ?? []).filter((mission) => mission.assigned_to === authorization.userId);
  const visibleTasks = canViewAll
    ? tasksResult.data ?? []
    : (tasksResult.data ?? []).filter((task) => task.assigned_to === authorization.userId);
  const visibleConferences = canViewAll
    ? conferences
    : conferences.filter((conference) =>
        (participantMap.get(conference.id) ?? []).some((participant) => participant.id === authorization.userId),
      );
  const visibleDecisions = canViewAll
    ? decisions
    : decisions.filter((decision) => decision.assigned_to === authorization.userId);
  const subjectIds=[...new Set(visibleMissions.flatMap(m=>m.subject_id?[m.subject_id]:[]))];
  const [subjectRows,archiveRows]=subjectIds.length?await Promise.all([
    authorization.client.from("production_subjects").select("id,title,conductor_id").in("id",subjectIds),
    authorization.client.from("editorial_archives").select("subject_id").in("subject_id",subjectIds).is("archived_at",null).limit(1000)
  ]):[{data:[],error:null},{data:[],error:null}];
  if(subjectRows.error||archiveRows.error)return NextResponse.json({error:"Liens de production indisponibles."},{status:503});
  const subjectMap=new Map<string,{id:string;title:string;conductor_id:string}>((subjectRows.data??[]).map(s=>[s.id,s]));
  const archiveCounts=new Map<string,number>();for(const a of archiveRows.data??[])if(a.subject_id)archiveCounts.set(a.subject_id,(archiveCounts.get(a.subject_id)??0)+1);
  const visibleEventIds = new Set([
    ...visibleDecisions.flatMap((decision) => decision.event_id ? [decision.event_id] : []),
    ...visibleMissions.flatMap((mission) => mission.event_id ? [mission.event_id] : []),
    ...visibleConferences.flatMap((conference) => (eventMapByConference.get(conference.id) ?? []).map((event) => event.id)),
  ]);

  return NextResponse.json({
    conferences: visibleConferences.map((conference) => ({
      ...conference,
      moderator_name: conference.moderator_id ? namesById.get(conference.moderator_id) ?? null : null,
      minutes_validator_name:conference.minutes_validated_by?namesById.get(conference.minutes_validated_by)??null:null,
      participants: participantMap.get(conference.id) ?? [],
      events: eventMapByConference.get(conference.id) ?? [],
    })),
    decisions: visibleDecisions.map((decision) => ({
      ...decision,
      assignee_name: decision.assigned_to ? namesById.get(decision.assigned_to) ?? null : null,
      author_name:decision.created_by?namesById.get(decision.created_by)??null:null,
      mission_id: missionByDecision.get(decision.id) ?? null,
      event_title: decision.event_id ? eventMap.get(decision.event_id)?.title ?? (eventMapByConference.get(decision.conference_id??"")??[]).find(e=>e.id===decision.event_id)?.title ?? null : null,
    })),
    missions: visibleMissions.map((mission) => ({
      ...mission,
      subject_title:mission.subject_id?subjectMap.get(mission.subject_id)?.title??null:null,
      conductor_id:mission.subject_id?subjectMap.get(mission.subject_id)?.conductor_id??null:null,
      archive_count:mission.subject_id?archiveCounts.get(mission.subject_id)??0:0,
      assignee_name: mission.assigned_to ? namesById.get(mission.assigned_to) ?? null : null,
      event_title: mission.event_id ? eventMap.get(mission.event_id)?.title ?? null : null,
    })),
    tasks: visibleTasks.map((task) => ({
      ...task,
      assignee_name: task.assigned_to ? namesById.get(task.assigned_to) ?? null : null,
    })),
    events: canViewAll ? eventsResult.data ?? [] : (eventsResult.data ?? []).filter((event) => visibleEventIds.has(event.id)),
    watchItems: canViewAll
      ? watchItemsResult.data ?? []
      : (watchItemsResult.data ?? []).filter((item) => visibleDecisions.some((decision) => decision.watch_item_id === item.id)),
    users: manager ? users : users.filter((user) => user.id === authorization.userId),
  });
}

