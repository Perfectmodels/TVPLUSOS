import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";

export async function GET(request: Request) {
  const auth = await authorizeProduction(request, "digital");
  if ("response" in auth) return auth.response;
  const [events, subjects] = await Promise.all([
    auth.client.from("editorial_events").select("id, title, description, priority, status").in("status", ["valide", "actif", "en_suivi"]).is("archived_at", null).order("updated_at", { ascending: false }).limit(200),
    auth.client.from("production_subjects").select("id, title, angle, workflow_state").in("workflow_state", ["livre", "diffuse"]).is("archived_at", null).order("updated_at", { ascending: false }).limit(200),
  ]);
  if (events.error || subjects.error) return NextResponse.json({ error: events.error?.message ?? subjects.error?.message }, { status: 500 });
  return NextResponse.json({ sources: [
    ...(events.data ?? []).map((item) => ({ id: item.id, kind: "event", title: item.title, text: item.description ?? "", status: item.status })),
    ...(subjects.data ?? []).map((item) => ({ id: item.id, kind: "subject", title: item.title, text: item.angle ?? "", status: item.workflow_state })),
  ] }, { headers: { "Cache-Control": "no-store" } });
}
