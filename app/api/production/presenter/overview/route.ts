import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { hasBusinessRole } from "@/lib/types";

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "presenter");
  if ("response" in authorization) return authorization.response;
  if (!hasBusinessRole(authorization.roleMetiers, "presentateur")) {
    return NextResponse.json({ error: "Cet espace est réservé aux présentateurs." }, { status: 403 });
  }

  const { data: conductors, error: conductorsError } = await authorization.client
    .from("production_conductors")
    .select("id, name, air_date, presenter_id, updated_at")
    .eq("presenter_id", authorization.userId)
    .is("archived_at", null)
    .order("air_date", { ascending: true })
    .limit(100);
  if (conductorsError) return NextResponse.json({ error: conductorsError.message }, { status: 500 });

  const rows = conductors ?? [];
  const conductorIds = rows.map((conductor) => conductor.id);
  if (!conductorIds.length) return NextResponse.json({ conductors: [], subjects: [], guests: [] });

  const subjectsResult = await authorization.client
    .from("production_subjects")
    .select("id, conductor_id, title, angle, show_name, subject_type, workflow_state, broadcast_at, duration_seconds, guest_names, script, presenter_ready, position, live_state, actual_started_at, actual_ended_at, actual_duration_seconds, updated_at")
    .in("conductor_id", conductorIds)
    .is("archived_at", null)
    .order("position")
    .limit(1000);
  if (subjectsResult.error) return NextResponse.json({ error: subjectsResult.error.message }, { status: 500 });

  const showNames = Array.from(new Set(rows.flatMap((conductor) => [
    conductor.name,
    ...(subjectsResult.data ?? [])
      .filter((subject) => subject.conductor_id === conductor.id)
      .map((subject) => subject.show_name)
      .filter(Boolean),
  ])));
  const dates = Array.from(new Set(rows.map((conductor) => conductor.air_date)));
  const guestsResult = showNames.length
    ? await authorization.client
        .from("production_guests")
        .select("id, name, show_name, air_date, stage")
        .in("show_name", showNames)
        .in("air_date", dates)
        .is("archived_at", null)
        .order("name")
        .limit(500)
    : { data: [], error: null };
  if (guestsResult.error) return NextResponse.json({ error: guestsResult.error.message }, { status: 500 });

  return NextResponse.json({
    conductors: rows,
    subjects: subjectsResult.data ?? [],
    guests: (guestsResult.data ?? []).map((guest) => ({
      id: guest.id,
      name: guest.name,
      show_name: guest.show_name,
      air_date: guest.air_date,
      stage: guest.stage,
    })),
  });
}