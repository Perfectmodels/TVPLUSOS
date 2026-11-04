import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  { params }: { params: { alertId: string } },
) {
  const authorization = await authorizeProduction(request, "overview");
  if ("response" in authorization) return authorization.response;
  if (!UUID.test(params.alertId)) {
    return NextResponse.json({ error: "Cette alerte est introuvable." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    Object.keys(body).length !== 1 ||
    !("action" in body) ||
    body.action !== "resolve"
  ) {
    return NextResponse.json({ error: "L’action demandée est invalide." }, { status: 400 });
  }

  const { data, error } = await authorization.client
    .from("production_alerts")
    .update({ status: "resolved", resolved_at: new Date().toISOString() })
    .eq("id", params.alertId)
    .eq("status", "active")
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Cette alerte est déjà traitée ou introuvable." }, { status: 409 });
  return NextResponse.json({ resolved: true });
}
