import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "overview");
  if ("response" in authorization) return authorization.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["title", "detail", "severity"].includes(key)) ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 120 ||
    (body.detail !== undefined &&
      (typeof body.detail !== "string" || body.detail.length > 1000)) ||
    (body.severity !== "attention" && body.severity !== "urgent")
  ) {
    return NextResponse.json({ error: "Les informations de l’alerte sont invalides." }, { status: 400 });
  }

  const { data, error } = await authorization.client
    .from("production_alerts")
    .insert({
      title: body.title.trim(),
      detail: typeof body.detail === "string" ? body.detail.trim() : "",
      severity: body.severity,
      created_by: authorization.userId,
    })
    .select("id, title, detail, severity, status, created_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ alert: data }, { status: 201 });
}
