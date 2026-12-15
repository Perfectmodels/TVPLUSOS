import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "editorial");
  if ("response" in authorization) return authorization.response;

  const [sourceResult, watchResult, eventResult] = await Promise.all([
    authorization.client
      .from("editorial_sources")
      .select("id, name, source_type, url, country, reliability, confidential, alias, notes, created_at")
      .is("archived_at", null)
      .order("name")
      .limit(200),
    authorization.client
      .from("editorial_watch_items")
      .select("id, title, content, summary, source_url, source_label, published_at, country, urgency, reliability, status, detected_at, created_by, created_at, updated_at")
      .is("archived_at", null)
      .order("detected_at", { ascending: false })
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
  const watchIds = watchItems.map((item) => item.id);
  const eventIds = (eventResult.data ?? []).map((event) => event.id);
  const [sourceLinksResult, verificationResult, eventLinksResult] = await Promise.all([
    watchIds.length
      ? authorization.client
          .from("editorial_watch_sources")
          .select("watch_item_id, source_id")
          .in("watch_item_id", watchIds)
      : Promise.resolve({ data: [], error: null }),
    watchIds.length
      ? authorization.client
          .from("editorial_verifications")
          .select("id, watch_item_id, method, outcome, notes, evidence_url, verified_by, created_at")
          .in("watch_item_id", watchIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    eventIds.length
      ? authorization.client
          .from("editorial_event_watch_items")
          .select("event_id, watch_item_id")
          .in("event_id", eventIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const relationError = sourceLinksResult.error ?? verificationResult.error ?? eventLinksResult.error;
  if (relationError) return NextResponse.json({ error: relationError.message }, { status: 500 });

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
  const sourcesById = new Map(sourceRows.map((source) => [source.id, source]));
  const linksByWatch = new Map<string, string[]>();
  for (const relation of sourceLinksResult.data ?? []) {
    const ids = linksByWatch.get(relation.watch_item_id) ?? [];
    ids.push(relation.source_id);
    linksByWatch.set(relation.watch_item_id, ids);
  }
  const verificationsByWatch = new Map<string, typeof verificationResult.data>();
  for (const verification of verificationResult.data ?? []) {
    const rows = verificationsByWatch.get(verification.watch_item_id) ?? [];
    rows.push(verification);
    verificationsByWatch.set(verification.watch_item_id, rows);
  }
  const eventWatchIds = new Map<string, string[]>();
  for (const relation of eventLinksResult.data ?? []) {
    const ids = eventWatchIds.get(relation.event_id) ?? [];
    ids.push(relation.watch_item_id);
    eventWatchIds.set(relation.event_id, ids);
  }

  return NextResponse.json({
    sources: sourceRows,
    watchItems: watchItems.map((item) => {
      const linkedSources = (linksByWatch.get(item.id) ?? [])
        .map((id) => sourcesById.get(id))
        .filter(Boolean);
      const hidePrivateReference =
        !canManageEditorial(authorization.appRole, authorization.roleMetiers) &&
        linkedSources.some((source) => source?.confidential);
      return {
        ...item,
        source_url: hidePrivateReference ? "" : item.source_url,
        sourceIds: linksByWatch.get(item.id) ?? [],
        sources: linkedSources,
        verifications: (verificationsByWatch.get(item.id) ?? []).map((verification) => ({
          ...verification,
          evidence_url: hidePrivateReference ? "" : verification.evidence_url,
        })),
      };
    }),
    events: (eventResult.data ?? []).map((event) => ({
      ...event,
      watchItemIds: eventWatchIds.get(event.id) ?? [],
    })),
  });
}
