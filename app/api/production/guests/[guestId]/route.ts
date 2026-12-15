import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageGuests, isGuestStage } from "@/lib/production";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TRANSITIONS = {
  confirm: { from: "invite_sent", to: "confirmed" },
  enroute: { from: "qr_issued", to: "en_route" },
  ready: { from: "makeup_2", to: "ready" },
  finish: { from: "on_stage", to: "finished" },
} as const;

export async function PATCH(
  request: Request,
  { params }: { params: { guestId: string } },
) {
  const authorization = await authorizeProduction(request, "guests");
  if ("response" in authorization) return authorization.response;
  if (!canManageGuests(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La gestion des invitations est réservée à la rédaction." }, { status: 403 });
  }
  if (!UUID.test(params.guestId)) {
    return NextResponse.json({ error: "Cet invité est introuvable." }, { status: 404 });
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
    typeof body.action !== "string" ||
    !(body.action in TRANSITIONS)
  ) {
    return NextResponse.json({ error: "L’étape demandée est invalide." }, { status: 400 });
  }
  const transition = TRANSITIONS[body.action as keyof typeof TRANSITIONS];
  if (!isGuestStage(transition.from) || !isGuestStage(transition.to)) {
    return NextResponse.json({ error: "L’étape demandée est invalide." }, { status: 400 });
  }

  const changes: Record<string, string> = {
    stage: transition.to,
    updated_at: new Date().toISOString(),
  };
  if (body.action === "confirm") changes.confirmed_at = new Date().toISOString();
  const { data, error } = await authorization.client
    .from("production_guests")
    .update(changes)
    .eq("id", params.guestId)
    .eq("stage", transition.from)
    .is("archived_at", null)
    .select("id, guest_reference, name, email, phone, show_name, air_date, stage, confirmed_at, qr_issued_at, created_at, sms_invitation_status, sms_invitation_accepted_at")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) {
    return NextResponse.json(
      { error: "Le statut de l’invité a changé. Actualisez la liste avant de continuer." },
      { status: 409 },
    );
  }
  return NextResponse.json({ guest: data });
}

export async function DELETE(
  request: Request,
  { params }: { params: { guestId: string } },
) {
  const authorization = await authorizeProduction(request, "guests");
  if ("response" in authorization) return authorization.response;
  if (!canManageGuests(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La gestion des invitations est réservée à la rédaction." }, { status: 403 });
  }
  if (!UUID.test(params.guestId)) {
    return NextResponse.json({ error: "Cet invité est introuvable." }, { status: 404 });
  }

  const { data, error } = await authorization.client
    .from("production_guests")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", params.guestId)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Cet invité est introuvable." }, { status: 404 });
  return NextResponse.json({ archived: true });
}
