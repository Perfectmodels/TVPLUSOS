import { NextResponse } from "next/server";
import { authorizeUser } from "@/lib/admin-api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(request: Request) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente") {
    return NextResponse.json({ error: "Le compte est en attente d’activation." }, { status: 403 });
  }

  const [notifications, unread] = await Promise.all([
    authorization.client
      .from("editorial_notifications")
      .select("id, notification_type, entity_type, entity_id, title, message, created_at, read_at")
      .eq("user_id", authorization.userId)
      .order("created_at", { ascending: false })
      .limit(50),
    authorization.client
      .from("editorial_notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", authorization.userId)
      .is("read_at", null),
  ]);
  const error = notifications.error ?? unread.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    notifications: notifications.data ?? [],
    unreadCount: unread.count ?? 0,
  });
}

export async function PATCH(request: Request) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (authorization.appRole === "en_attente") {
    return NextResponse.json({ error: "Le compte est en attente d’activation." }, { status: 403 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body) || Object.keys(body).some((key) => key !== "notificationId" && key !== "markAllRead")) {
    return NextResponse.json({ error: "La demande de mise à jour est invalide." }, { status: 400 });
  }

  if (body.markAllRead === true && body.notificationId === undefined) {
    const { error, count } = await authorization.client
      .from("editorial_notifications")
      .update({ read_at: new Date().toISOString() }, { count: "exact" })
      .eq("user_id", authorization.userId)
      .is("read_at", null);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ read: true, updated: count ?? 0 });
  }

  if (typeof body.notificationId !== "string" || !UUID.test(body.notificationId)) {
    return NextResponse.json({ error: "La notification sélectionnée est invalide." }, { status: 400 });
  }
  const { data: existing, error: existingError } = await authorization.client
    .from("editorial_notifications")
    .select("id, read_at")
    .eq("id", body.notificationId)
    .eq("user_id", authorization.userId)
    .maybeSingle();
  if (existingError) return NextResponse.json({ error: existingError.message }, { status: 500 });
  if (!existing) return NextResponse.json({ error: "Cette notification est introuvable." }, { status: 404 });
  if (existing.read_at) return NextResponse.json({ read: true });

  const { error } = await authorization.client
    .from("editorial_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", body.notificationId)
    .eq("user_id", authorization.userId)
    .is("read_at", null);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ read: true });
}
