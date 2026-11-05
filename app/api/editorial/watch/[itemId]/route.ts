import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import {
  canManageEditorial,
  isOneOf,
  SOURCE_RELIABILITY,
  WATCH_STATUSES,
  WATCH_URGENCIES,
} from "@/lib/editorial";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PATCH(
  request: Request,
  { params }: { params: { itemId: string } },
) {
  const authorization = await authorizeProduction(request, "editorial");
  if ("response" in authorization) return authorization.response;
  if (!UUID.test(params.itemId)) {
    return NextResponse.json({ error: "Cet élément de veille est introuvable." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body) || !Object.keys(body).length) {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }

  const manager = canManageEditorial(authorization.appRole, authorization.roleMetiers);
  const allowedFields = manager
    ? new Set(["title", "content", "summary", "sourceUrl", "country", "urgency", "reliability", "status"])
    : new Set(["status"]);
  if (Object.keys(body).some((key) => !allowedFields.has(key))) {
    return NextResponse.json({ error: "Vous ne pouvez pas modifier ces informations." }, { status: 403 });
  }

  const { data: current, error: currentError } = await authorization.client
    .from("editorial_watch_items")
    .select("id, title, created_by, status")
    .eq("id", params.itemId)
    .is("archived_at", null)
    .maybeSingle();
  if (currentError) return NextResponse.json({ error: currentError.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "Cet élément de veille est introuvable." }, { status: 404 });
  if (!manager && current.created_by !== authorization.userId) {
    return NextResponse.json({ error: "Vous ne pouvez modifier que vos propres éléments de veille." }, { status: 403 });
  }

  const changes: Record<string, unknown> = { updated_by: authorization.userId };
  for (const [field, max, column] of [
    ["title", 200, "title"],
    ["content", 12000, "content"],
    ["summary", 2000, "summary"],
    ["country", 100, "country"],
  ] as const) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== "string" || body[field].length > max || (field === "title" && !body[field].trim())) {
      return NextResponse.json({ error: `Le champ ${field} est invalide.` }, { status: 400 });
    }
    changes[column] = body[field].trim();
  }
  if (body.sourceUrl !== undefined) {
    if (typeof body.sourceUrl !== "string" || body.sourceUrl.length > 2048) {
      return NextResponse.json({ error: "L’URL de la source est invalide." }, { status: 400 });
    }
    if (body.sourceUrl) {
      try {
        const url = new URL(body.sourceUrl);
        if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error();
      } catch {
        return NextResponse.json({ error: "L’URL de la source doit utiliser HTTP ou HTTPS." }, { status: 400 });
      }
    }
    changes.source_url = body.sourceUrl.trim();
  }
  if (body.urgency !== undefined) {
    if (!isOneOf(WATCH_URGENCIES, body.urgency)) {
      return NextResponse.json({ error: "Le niveau d’urgence est invalide." }, { status: 400 });
    }
    changes.urgency = body.urgency;
  }
  if (body.reliability !== undefined) {
    if (!isOneOf(SOURCE_RELIABILITY, body.reliability)) {
      return NextResponse.json({ error: "Le niveau de fiabilité est invalide." }, { status: 400 });
    }
    changes.reliability = body.reliability;
  }
  if (body.status !== undefined) {
    if (!isOneOf(WATCH_STATUSES, body.status) || ["transforme", "archive", "fusionne"].includes(body.status)) {
      return NextResponse.json({ error: "Ce statut nécessite une action dédiée (événement, fusion ou archivage)." }, { status: 400 });
    }
    if (!manager && body.status !== "a_examiner" && body.status !== "en_verification") {
      return NextResponse.json({ error: "Ce statut est réservé à la rédaction en chef." }, { status: 403 });
    }
    const allowedTransitions: Record<string, readonly string[]> = {
      nouveau: ["a_examiner", "en_verification", "retenu", "rejete"],
      a_examiner: ["nouveau", "en_verification", "retenu", "rejete"],
      en_verification: ["a_examiner", "retenu", "rejete"],
      retenu: ["a_examiner", "rejete"],
      rejete: ["a_examiner"],
    };
    if (!allowedTransitions[current.status]?.includes(body.status)) {
      return NextResponse.json({ error: "Cette transition de statut n’est pas autorisée." }, { status: 409 });
    }
    changes.status = body.status;
  }
  if (Object.keys(changes).length === 1) {
    return NextResponse.json({ error: "Aucune modification à enregistrer." }, { status: 400 });
  }

  const { data, error } = await authorization.client
    .from("editorial_watch_items")
    .update(changes)
    .eq("id", params.itemId)
    .is("archived_at", null)
    .select("id, title, content, summary, source_url, country, urgency, reliability, status, detected_at, created_by, created_at, updated_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await authorization.client.from("editorial_activity").insert({
    actor_id: authorization.userId,
    entity_type: "watch_item",
    entity_id: data.id,
    action: "update",
    summary: `Mise à jour de l’élément de veille : ${data.title}`,
  });
  return NextResponse.json({ item: data });
}

export async function DELETE(
  request: Request,
  { params }: { params: { itemId: string } },
) {
  const authorization = await authorizeProduction(request, "editorial");
  if ("response" in authorization) return authorization.response;
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "L’archivage est réservé à la rédaction en chef." }, { status: 403 });
  }
  if (!UUID.test(params.itemId)) {
    return NextResponse.json({ error: "Cet élément de veille est introuvable." }, { status: 404 });
  }

  const { data, error } = await authorization.client
    .from("editorial_watch_items")
    .update({ status: "archive", archived_at: new Date().toISOString(), updated_by: authorization.userId })
    .eq("id", params.itemId)
    .is("archived_at", null)
    .select("id, title")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Cet élément de veille est introuvable." }, { status: 404 });

  await authorization.client.from("editorial_activity").insert({
    actor_id: authorization.userId,
    entity_type: "watch_item",
    entity_id: data.id,
    action: "archive",
    summary: `Archivage de l’élément de veille : ${data.title}`,
  });
  return NextResponse.json({ archived: true });
}
