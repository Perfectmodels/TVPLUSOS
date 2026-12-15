import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";

function isIsoDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  );
}

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "overview",["writing","timeline","guests","presenter"]);
  if ("response" in authorization) return authorization.response;

  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  if (!isIsoDate(date)) {
    return NextResponse.json({ error: "La date demandée est invalide." }, { status: 400 });
  }

  const [conductorsResult, guestsResult, alertsResult] = await Promise.all([
    authorization.client
      .from("production_conductors")
      .select("id, name, air_date")
      .eq("air_date", date)
      .is("archived_at", null)
      .order("name"),
    authorization.client
      .from("production_guests")
      .select("id, name, email, show_name, air_date, stage, updated_at")
      .eq("air_date", date)
      .is("archived_at", null)
      .order("name"),
    authorization.client
      .from("production_alerts")
      .select("id, title, detail, severity, status, created_at")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (conductorsResult.error) {
    return NextResponse.json({ error: conductorsResult.error.message }, { status: 500 });
  }
  if (guestsResult.error) {
    return NextResponse.json({ error: guestsResult.error.message }, { status: 500 });
  }
  if (alertsResult.error) {
    return NextResponse.json({ error: alertsResult.error.message }, { status: 500 });
  }

  const conductors = conductorsResult.data ?? [];
  const guests = guestsResult.data ?? [];
  const conductorIds = conductors.map((conductor) => conductor.id);
  const subjectsResult = conductorIds.length
    ? await authorization.client
        .from("production_subjects")
        .select(
          "id, conductor_id, title, show_name, subject_type, workflow_state, broadcast_at, duration_seconds, jri_id, responsible_member_id, responsible_name, position",
        )
        .in("conductor_id", conductorIds)
        .is("archived_at", null)
        .order("position")
    : { data: [], error: null };
  if (subjectsResult.error) {
    return NextResponse.json({ error: subjectsResult.error.message }, { status: 500 });
  }

  const subjects = subjectsResult.data ?? [];
  const jriIds = Array.from(
    new Set(subjects.flatMap((subject) => (subject.jri_id ? [subject.jri_id] : []))),
  );
  const profileResult = jriIds.length
    ? await authorization.client.from("profiles").select("id, nom").in("id", jriIds)
    : { data: [], error: null };
  if (profileResult.error) {
    return NextResponse.json({ error: profileResult.error.message }, { status: 500 });
  }
  const jriNames = new Map(
    ((profileResult.data ?? []) as { id: string; nom: string }[]).map((profile) => [
      profile.id,
      profile.nom,
    ]),
  );
  const conductorNames = new Map(conductors.map((conductor) => [conductor.id, conductor.name]));
  const deliveredCount = subjects.filter(
    (subject) => subject.workflow_state === "livre" || subject.workflow_state === "diffuse",
  ).length;
  const pendingGuests = guests.filter(
    (guest) => guest.stage === "invite_sent" || guest.stage === "en_route",
  );
  const alerts = alertsResult.data ?? [];

  return NextResponse.json({
    date,
    conductorsCount: conductors.length,
    subjectsCount: subjects.length,
    progress: subjects.length ? Math.round((deliveredCount / subjects.length) * 100) : 0,
    guestCount: guests.length,
    activeGuestCount: guests.filter((guest) => guest.stage !== "finished").length,
    alertCount: pendingGuests.length + alerts.length,
    alerts,
    schedule: subjects.map((subject) => ({
      ...subject,
      conductor_name: conductorNames.get(subject.conductor_id) ?? "",
      jri_name: subject.responsible_name || (subject.jri_id ? jriNames.get(subject.jri_id) ?? null : null),
    })),
    guests,
  });
}
