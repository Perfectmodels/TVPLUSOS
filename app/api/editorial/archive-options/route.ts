import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "archives",["editorial","writing","timeline","digital"]);
  if ("response" in authorization) return authorization.response;
  const [events, subjects, publications] = await Promise.all([
    authorization.client
      .from("editorial_events")
      .select("id, title, country, priority, status")
      .is("archived_at", null)
      .order("updated_at", { ascending: false })
      .limit(200),
    authorization.client
      .from("production_subjects")
      .select("id, title, show_name")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(200),
    authorization.client
      .from("editorial_publications")
      .select("id, title, platform, status")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);
  const error = events.error ?? subjects.error ?? publications.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    events: events.data ?? [],
    subjects: subjects.data ?? [],
    publications: publications.data ?? [],
  });
}
