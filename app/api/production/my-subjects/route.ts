import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { hasBusinessRole } from "@/lib/types";

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "timeline");
  if ("response" in authorization) return authorization.response;

  if (
    !hasBusinessRole(authorization.roleMetiers, "journaliste") &&
    !hasBusinessRole(authorization.roleMetiers, "correspondant")
  ) {
    return NextResponse.json({ error: "Cet espace est réservé aux journalistes et correspondants." }, { status: 403 });
  }

  const { data: subjects, error } = await authorization.client
    .from("production_subjects")
    .select("id, conductor_id, title, angle, workflow_state, script, updated_at, broadcast_at")
    .eq("jri_id", authorization.userId)
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = subjects ?? [];
  const conductorIds = Array.from(new Set(rows.map((subject) => subject.conductor_id)));
  const conductorsResult = conductorIds.length
    ? await authorization.client
        .from("production_conductors")
        .select("id, name, air_date")
        .in("id", conductorIds)
        .is("archived_at", null)
    : { data: [], error: null };
  if (conductorsResult.error) return NextResponse.json({ error: conductorsResult.error.message }, { status: 500 });

  const conductors = new Map(
    (conductorsResult.data ?? []).map((conductor) => [conductor.id, conductor]),
  );
  return NextResponse.json({
    subjects: rows.map((subject) => ({
      ...subject,
      conductor: conductors.get(subject.conductor_id) ?? null,
    })),
  });
}
