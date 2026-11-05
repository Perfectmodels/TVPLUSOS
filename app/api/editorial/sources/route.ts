import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import {
  canManageEditorial,
  isOneOf,
  SOURCE_RELIABILITY,
  SOURCE_TYPES,
} from "@/lib/editorial";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validUrl(value: string) {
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
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La création de sources est réservée à la rédaction en chef." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["name", "sourceType", "url", "country", "reliability", "confidential", "alias", "notes"].includes(key)) ||
    typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 180 ||
    !isOneOf(SOURCE_TYPES, body.sourceType) ||
    (body.url !== undefined && (typeof body.url !== "string" || body.url.length > 2048 || !validUrl(body.url))) ||
    (body.country !== undefined && (typeof body.country !== "string" || body.country.length > 100)) ||
    (body.reliability !== undefined && !isOneOf(SOURCE_RELIABILITY, body.reliability)) ||
    (body.confidential !== undefined && typeof body.confidential !== "boolean") ||
    (body.alias !== undefined && (typeof body.alias !== "string" || body.alias.length > 180)) ||
    (body.notes !== undefined && (typeof body.notes !== "string" || body.notes.length > 2000)) ||
    (body.confidential === true && (typeof body.alias !== "string" || !body.alias.trim()))
  ) {
    return NextResponse.json({ error: "Les informations de la source sont invalides." }, { status: 400 });
  }

  const { data, error } = await authorization.client
    .from("editorial_sources")
    .insert({
      name: body.name.trim(),
      source_type: body.sourceType,
      url: typeof body.url === "string" ? body.url.trim() : "",
      country: typeof body.country === "string" ? body.country.trim() : "",
      reliability: isOneOf(SOURCE_RELIABILITY, body.reliability) ? body.reliability : "inconnue",
      confidential: body.confidential === true,
      alias: typeof body.alias === "string" ? body.alias.trim() : "",
      notes: typeof body.notes === "string" ? body.notes.trim() : "",
      created_by: authorization.userId,
      updated_by: authorization.userId,
    })
    .select("id, name, source_type, url, country, reliability, confidential, alias, notes, created_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await authorization.client.from("editorial_activity").insert({
    actor_id: authorization.userId,
    entity_type: "source",
    entity_id: data.id,
    action: "create",
    summary: `Création de la source : ${data.confidential ? data.alias : data.name}`,
  });
  return NextResponse.json({ source: data }, { status: 201 });
}
