import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";

function isIsoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
}

function addDays(value: string, amount: number) {
  const date = new Date(`${value}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "reports",["editorial","tasks","writing","timeline","digital","archives"]);
  if ("response" in authorization) return authorization.response;

  const params = new URL(request.url).searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const to = params.get("to") ?? today;
  const from = params.get("from") ?? addDays(to, -6);
  const span = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
  if (!isIsoDate(from) || !isIsoDate(to) || from > to || span > 90) {
    return NextResponse.json({ error: "La période doit être valide et ne pas dépasser 90 jours." }, { status: 400 });
  }
  const fromInstant = `${from}T00:00:00.000Z`;
  const toInstant = `${to}T23:59:59.999Z`;
  const limit = 2000;

  const [watch, verifications, events, subjects, conferences, decisions, missions, tasks, publications, archives, activity] = await Promise.all([
    authorization.client.from("editorial_watch_items").select("id, status, urgency, detected_at").is("archived_at", null).gte("detected_at", fromInstant).lte("detected_at", toInstant).limit(limit),
    authorization.client.from("editorial_verifications").select("id, created_at").gte("created_at", fromInstant).lte("created_at", toInstant).limit(limit),
    authorization.client.from("editorial_events").select("id, status, priority, created_at").is("archived_at", null).gte("created_at", fromInstant).lte("created_at", toInstant).limit(limit),
    authorization.client.from("production_subjects").select("id, workflow_state, delivered_at, broadcast_at, created_at").is("archived_at", null).gte("created_at", fromInstant).lte("created_at", toInstant).limit(limit),
    authorization.client.from("editorial_conferences").select("id, status, starts_at").is("archived_at", null).gte("starts_at", fromInstant).lte("starts_at", toInstant).limit(limit),
    authorization.client.from("editorial_decisions").select("id, status, created_at").is("archived_at", null).gte("created_at", fromInstant).lte("created_at", toInstant).limit(limit),
    authorization.client.from("editorial_missions").select("id, status, due_at, created_at").is("archived_at", null).gte("created_at", fromInstant).lte("created_at", toInstant).limit(limit),
    authorization.client.from("editorial_tasks").select("id, status, due_at, created_at").is("archived_at", null).gte("created_at", fromInstant).lte("created_at", toInstant).limit(limit),
    authorization.client.from("editorial_publications").select("id, platform, status, published_at, created_at").is("archived_at", null).gte("created_at", fromInstant).lte("created_at", toInstant).limit(limit),
    authorization.client.from("editorial_archives").select("id, created_at").is("archived_at", null).gte("created_at", fromInstant).lte("created_at", toInstant).limit(limit),
    authorization.client.from("editorial_activity").select("id, actor_id, entity_type, entity_id, action, summary, created_at").gte("created_at", fromInstant).lte("created_at", toInstant).order("created_at", { ascending: false }).limit(30),
  ]);
  const error = watch.error ?? verifications.error ?? events.error ?? subjects.error ?? conferences.error ?? decisions.error ?? missions.error ?? tasks.error ?? publications.error ?? archives.error ?? activity.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const watchRows = watch.data ?? [];
  const verificationRows = verifications.data ?? [];
  const eventRows = events.data ?? [];
  const subjectRows = subjects.data ?? [];
  const conferenceRows = conferences.data ?? [];
  const decisionRows = decisions.data ?? [];
  const missionRows = missions.data ?? [];
  const taskRows = tasks.data ?? [];
  const publicationRows = publications.data ?? [];
  const archiveRows = archives.data ?? [];
  const activityRows = activity.data ?? [];
  const now = Date.now();
  const overdueMissions = missionRows.filter((item) =>
    item.due_at && new Date(item.due_at).getTime() < now && !["livree", "validee", "annulee", "cloturee"].includes(item.status),
  );
  const overdueTasks = taskRows.filter((item) =>
    item.due_at && new Date(item.due_at).getTime() < now && item.status !== "terminee",
  );

  const days = Array.from({ length: span + 1 }, (_, index) => addDays(from, index));
  const daily = days.map((date) => ({
    date,
    watch: watchRows.filter((row) => row.detected_at.slice(0, 10) === date).length,
    subjects: subjectRows.filter((row) => row.created_at.slice(0, 10) === date).length,
    publications: publicationRows.filter((row) => row.created_at.slice(0, 10) === date).length,
  }));

  const actorIds = Array.from(new Set(activityRows.flatMap((row) => row.actor_id ? [row.actor_id] : [])));
  const actors = actorIds.length
    ? await authorization.client.from("profiles").select("id, nom").in("id", actorIds)
    : { data: [], error: null };
  if (actors.error) return NextResponse.json({ error: actors.error.message }, { status: 500 });
  const actorNames = new Map(((actors.data ?? []) as { id: string; nom: string }[]).map((profile) => [profile.id, profile.nom]));

  return NextResponse.json({
    period: { from, to },
    summary: {
      detected: watchRows.length,
      urgent: watchRows.filter((item) => item.urgency === "urgente").length,
      verifications: verificationRows.length,
      events: eventRows.length,
      activeEvents: eventRows.filter((item) => ["valide", "actif", "en_suivi"].includes(item.status)).length,
      conferences: conferenceRows.length,
      decisions: decisionRows.length,
      decisionsExecuted: decisionRows.filter((item) => item.status === "executee").length,
      subjects: subjectRows.length,
      subjectsDelivered: subjectRows.filter((item) => item.delivered_at !== null).length,
      subjectsBroadcast: subjectRows.filter((item) => item.broadcast_at !== null).length,
      missions: missionRows.length,
      overdueMissions: overdueMissions.length,
      tasks: taskRows.length,
      overdueTasks: overdueTasks.length,
      publications: publicationRows.length,
      publicationsPublished: publicationRows.filter((item) => item.status === "publiee").length,
      archives: archiveRows.length,
    },
    publicationPlatforms: Array.from(new Set(publicationRows.map((item) => item.platform))).map((platform) => ({
      platform,
      total: publicationRows.filter((item) => item.platform === platform).length,
      published: publicationRows.filter((item) => item.platform === platform && item.status === "publiee").length,
    })),
    daily,
    activity: activityRows.map((item) => ({ ...item, actor_name: item.actor_id ? actorNames.get(item.actor_id) ?? "Utilisateur archivé" : "Système" })),
  });
}
