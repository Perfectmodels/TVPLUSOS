import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageGuests } from "@/lib/production";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  );
}

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "guests");
  if ("response" in authorization) return authorization.response;

  const url = new URL(request.url);
  const requestedDate = url.searchParams.get("date");
  let query = authorization.client
    .from("production_guests")
    .select("id, guest_reference, name, email, phone, show_name, air_date, stage, confirmed_at, qr_issued_at, created_at")
    .is("archived_at", null)
    .order("air_date", { ascending: true })
    .order("name");
  if (requestedDate) {
    if (!isIsoDate(requestedDate)) {
      return NextResponse.json({ error: "La date demandée est invalide." }, { status: 400 });
    }
    query = query.eq("air_date", requestedDate);
  }
  const { data, error } = await query.limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ guests: data ?? [] });
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "guests");
  if ("response" in authorization) return authorization.response;
  if (!canManageGuests(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La gestion des invitations est réservée à la rédaction." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some(
      (key) => !["name", "email", "phone", "showName", "airDate"].includes(key),
    ) ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.trim().length > 120 ||
    typeof body.email !== "string" ||
    body.email.trim().length > 320 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ||
    (body.phone !== undefined &&
      (typeof body.phone !== "string" || body.phone.length > 40)) ||
    (body.showName !== undefined &&
      (typeof body.showName !== "string" || body.showName.length > 120)) ||
    !isIsoDate(body.airDate)
  ) {
    return NextResponse.json(
      { error: "Les informations de l’invité sont invalides." },
      { status: 400 },
    );
  }

  const { data, error } = await authorization.client
    .from("production_guests")
    .insert({
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      phone: typeof body.phone === "string" ? body.phone.trim() : "",
      show_name: typeof body.showName === "string" ? body.showName.trim() : "",
      air_date: body.airDate,
      invited_by: authorization.userId,
    })
    .select("id, guest_reference, name, email, phone, show_name, air_date, stage, confirmed_at, qr_issued_at, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ guest: data }, { status: 201 });
}
