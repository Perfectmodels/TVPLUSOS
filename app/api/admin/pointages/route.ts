import { NextResponse } from "next/server";
import { authorizeUser } from "@/lib/admin-api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function librevilleDateTime() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Libreville",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Libreville",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return { day: parts, time };
}

export async function POST(request: Request) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (!["admin", "rh", "pointeur"].includes(authorization.appRole)) {
    return NextResponse.json({ error: "Le pointage est réservé aux administrateurs, aux RH et aux pointeurs." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body) || Object.keys(body).some((key) => key !== "memberId" && key !== "action") || typeof body.memberId !== "string" || !UUID.test(body.memberId) || (body.action !== "arrivee" && body.action !== "depart")) {
    return NextResponse.json({ error: "Les informations du pointage sont invalides." }, { status: 400 });
  }
  const { day, time } = librevilleDateTime();
  const { data, error } = await authorization.client.rpc("record_attendance", {
    p_member_id: body.memberId,
    p_action: body.action,
    p_actor_id: authorization.userId,
    p_jour: day,
    p_heure: time,
  });
  if (error) {
    const status = error.code === "P0002" ? 404 : error.code === "23514" ? 409 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
  if (!isRecord(data) || typeof data.membre_id !== "string") {
    return NextResponse.json({ error: "Le serveur n’a pas confirmé le pointage." }, { status: 500 });
  }
  await authorization.client.from("activity_log").insert({
    actor_id: authorization.userId,
    role_key: "pointage",
    entity_id: data.membre_id,
    action: "update",
    summary: `${body.action === "arrivee" ? "Arrivée" : "Départ"} pointée pour le ${day} à ${time.slice(0, 5)}`,
  });
  return NextResponse.json({ pointage: { membre_id: data.membre_id, jour: data.jour, arrivee: data.arrivee, depart: data.depart } });
}
