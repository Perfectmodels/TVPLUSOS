import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageGuests } from "@/lib/production";
import { hasBusinessRole } from "@/lib/types";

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
  if (requestedDate && !isIsoDate(requestedDate)) {
    return NextResponse.json({ error: "La date demandée est invalide." }, { status: 400 });
  }
  if (
    hasBusinessRole(authorization.roleMetiers, "presentateur") &&
    !canManageGuests(authorization.appRole, authorization.roleMetiers)
  ) {
    const { data: conductors, error: conductorError } = await authorization.client
      .from("production_conductors")
      .select("id, name, air_date")
      .eq("presenter_id", authorization.userId)
      .is("archived_at", null);
    if (conductorError) return NextResponse.json({ error: conductorError.message }, { status: 500 });
    const assigned = (conductors ?? []).filter((conductor) => !requestedDate || conductor.air_date === requestedDate);
    if (!assigned.length) return NextResponse.json({ guests: [] });
    const conductorIds = assigned.map((conductor) => conductor.id);
    const { data: subjects, error: subjectsError } = await authorization.client
      .from("production_subjects")
      .select("conductor_id, show_name")
      .in("conductor_id", conductorIds)
      .is("archived_at", null);
    if (subjectsError) return NextResponse.json({ error: subjectsError.message }, { status: 500 });
    const showsByDate = new Map<string, Set<string>>();
    for (const conductor of assigned) {
      const names = showsByDate.get(conductor.air_date) ?? new Set<string>();
      names.add(conductor.name);
      for (const subject of subjects ?? []) {
        if (subject.conductor_id === conductor.id && subject.show_name) names.add(subject.show_name);
      }
      showsByDate.set(conductor.air_date, names);
    }
    const dates = Array.from(showsByDate.keys());
    const showNames = Array.from(new Set(Array.from(showsByDate.values()).flatMap((names) => Array.from(names))));
    const { data, error } = await authorization.client
      .from("production_guests")
      .select("id, name, show_name, air_date, stage, confirmed_at, qr_issued_at, created_at")
      .in("air_date", dates)
      .in("show_name", showNames)
      .is("archived_at", null)
      .order("air_date", { ascending: true })
      .order("name")
      .limit(200);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const guests = (data ?? [])
      .filter((guest) => showsByDate.get(guest.air_date)?.has(guest.show_name))
      .map((guest) => ({
        id: guest.id,
        name: guest.name,
        show_name: guest.show_name,
        air_date: guest.air_date,
        stage: guest.stage,
        confirmed_at: guest.confirmed_at,
        qr_issued_at: guest.qr_issued_at,
        created_at: guest.created_at,
      }));
    return NextResponse.json({ guests });
  }

  let query = authorization.client
    .from("production_guests")
    .select("id, guest_reference, name, email, phone, show_name, air_date, stage, confirmed_at, qr_issued_at, created_at")
    .is("archived_at", null)
    .order("air_date", { ascending: true })
    .order("name");
  if (requestedDate) {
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
