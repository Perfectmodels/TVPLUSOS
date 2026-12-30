import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { WATCH_ROW_SELECT, visibleWatchRow } from "@/lib/watch-history";

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "editorial");
  if ("response" in authorization) return authorization.response;

  const dashboard=new URL(request.url).searchParams.get("view")==="dashboard";
  const [sourceResult, watchResult, eventResult] = await Promise.all([
    authorization.client
      .from("editorial_sources")
      .select("id, name, source_type, url, country, reliability, confidential, alias, notes, created_at")
      .is("archived_at", null)
      .order("name")
      .limit(200),
    authorization.client
      .from("editorial_watch_items")
      .select(dashboard?"id,title,country,urgency,reliability,status,detected_at,verifications:editorial_verifications(outcome,created_at)":WATCH_ROW_SELECT)
      .is("archived_at", null)
      .order("detected_at", { ascending: false }).order("id",{ascending:false}).order("created_at",{ascending:false,referencedTable:"verifications"})
      .limit(500),
    authorization.client
      .from("editorial_events")
      .select("id, title, description, country, location, priority, status, created_at, updated_at")
      .is("archived_at", null)
      .order("updated_at", { ascending: false })
      .limit(50),
  ]);

  const error = sourceResult.error ?? watchResult.error ?? eventResult.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const watchItems = watchResult.data ?? [];
  const eventIds = (eventResult.data ?? []).map((event) => event.id);
  const eventLinksResult = eventIds.length
    ? await authorization.client.from("editorial_event_watch_items").select("event_id, watch_item_id").in("event_id", eventIds)
    : {data:[],error:null};
  if (eventLinksResult.error) return NextResponse.json({ error: "Relations éditoriales indisponibles." }, { status: 503 });
  const sourceRows = (sourceResult.data ?? []).map((source) => ({
    ...source,
    name:
      source.confidential && !canManageEditorial(authorization.appRole, authorization.roleMetiers)
        ? source.alias
        : source.name,
    alias: undefined,
    notes:
      canManageEditorial(authorization.appRole, authorization.roleMetiers) ? source.notes : "",
    url:
      source.confidential && !canManageEditorial(authorization.appRole, authorization.roleMetiers)
        ? ""
        : source.url,
  }));
  const eventWatchIds = new Map<string, string[]>();
  for (const relation of eventLinksResult.data ?? []) {
    const ids = eventWatchIds.get(relation.event_id) ?? [];
    ids.push(relation.watch_item_id);
    eventWatchIds.set(relation.event_id, ids);
  }

  return NextResponse.json({
    sources: sourceRows,
    watchItems: watchItems.map(item=>visibleWatchRow(item as unknown as Record<string,unknown>,canManageEditorial(authorization.appRole,authorization.roleMetiers))),
    events: (eventResult.data ?? []).map((event) => ({
      ...event,
      watchItemIds: eventWatchIds.get(event.id) ?? [],
    })),
  },{headers:{"Cache-Control":"private, no-store"}});
}
