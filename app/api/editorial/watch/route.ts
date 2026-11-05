import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { isOneOf, SOURCE_RELIABILITY, WATCH_URGENCIES } from "@/lib/editorial";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isHttpUrl(value: string) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "editorial");
  if ("response" in authorization) return authorization.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }

  const sourceIds = isRecord(body) ? body.sourceIds : undefined;
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["title", "content", "summary", "sourceUrl", "country", "urgency", "reliability", "sourceIds"].includes(key)) ||
    typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 200 ||
    (body.content !== undefined && (typeof body.content !== "string" || body.content.length > 12000)) ||
    (body.summary !== undefined && (typeof body.summary !== "string" || body.summary.length > 2000)) ||
    (body.sourceUrl !== undefined && (typeof body.sourceUrl !== "string" || body.sourceUrl.length > 2048 || !isHttpUrl(body.sourceUrl))) ||
    (body.country !== undefined && (typeof body.country !== "string" || body.country.length > 100)) ||
    (body.urgency !== undefined && !isOneOf(WATCH_URGENCIES, body.urgency)) ||
    (body.reliability !== undefined && !isOneOf(SOURCE_RELIABILITY, body.reliability)) ||
    (sourceIds !== undefined && (!Array.isArray(sourceIds) || sourceIds.length > 10 || !sourceIds.every((id) => typeof id === "string" && UUID.test(id))))
  ) {
    return NextResponse.json({ error: "Les informations de l’élément de veille sont invalides." }, { status: 400 });
  }

  const uniqueSourceIds = Array.from(new Set((sourceIds ?? []) as string[]));
  if (uniqueSourceIds.length) {
    const { data: sources, error: sourceError } = await authorization.client
      .from("editorial_sources")
      .select("id")
      .in("id", uniqueSourceIds)
      .is("archived_at", null);
    if (sourceError) return NextResponse.json({ error: sourceError.message }, { status: 500 });
    if ((sources ?? []).length !== uniqueSourceIds.length) {
      return NextResponse.json({ error: "Une ou plusieurs sources sont indisponibles." }, { status: 400 });
    }
  }

  const { data: item, error } = await authorization.client
    .from("editorial_watch_items")
    .insert({
      title: body.title.trim(),
      content: typeof body.content === "string" ? body.content.trim() : "",
      summary: typeof body.summary === "string" ? body.summary.trim() : "",
      source_url: typeof body.sourceUrl === "string" ? body.sourceUrl.trim() : "",
      country: typeof body.country === "string" ? body.country.trim() : "",
      urgency: isOneOf(WATCH_URGENCIES, body.urgency) ? body.urgency : "normale",
      reliability: isOneOf(SOURCE_RELIABILITY, body.reliability) ? body.reliability : "inconnue",
      status: "nouveau",
      created_by: authorization.userId,
      updated_by: authorization.userId,
    })
    .select("id, title, content, summary, source_url, country, urgency, reliability, status, detected_at, created_by, created_at, updated_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (uniqueSourceIds.length) {
    const { error: linksError } = await authorization.client
      .from("editorial_watch_sources")
      .insert(uniqueSourceIds.map((sourceId) => ({ watch_item_id: item.id, source_id: sourceId })));
    if (linksError) {
      await authorization.client
        .from("editorial_watch_items")
        .update({ archived_at: new Date().toISOString(), updated_by: authorization.userId })
        .eq("id", item.id);
      return NextResponse.json({ error: "L’élément a été créé, mais ses sources n’ont pas pu être associées." }, { status: 500 });
    }
  }

  await authorization.client.from("editorial_activity").insert({
    actor_id: authorization.userId,
    entity_type: "watch_item",
    entity_id: item.id,
    action: "create",
    summary: `Nouvel élément de veille : ${item.title}`,
  });
  return NextResponse.json({ item }, { status: 201 });
}
