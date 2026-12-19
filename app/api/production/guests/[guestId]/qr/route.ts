import {guestPassKey} from "@/lib/guest-pass-key";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { createGuestQrToken } from "@/lib/guest-qr";
import { canManageGuests } from "@/lib/production";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
  request: Request,
  { params }: { params: { guestId: string } },
) {
  const authorization = await authorizeProduction(request, "guests");
  if ("response" in authorization) return authorization.response;
  if (!canManageGuests(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La gestion des QR invités est réservée à la rédaction." }, { status: 403 });
  }
  if (!UUID.test(params.guestId)) {
    return NextResponse.json({ error: "Cet invité est introuvable." }, { status: 404 });
  }

  const { data: guest, error: guestError } = await authorization.client
    .from("production_guests")
    .select("id, stage, guest_reference")
    .eq("id", params.guestId)
    .is("archived_at", null)
    .maybeSingle();
  if (guestError) return NextResponse.json({ error: guestError.message }, { status: 500 });
  if (!guest) return NextResponse.json({ error: "Cet invité est introuvable." }, { status: 404 });
  if (guest.stage !== "confirmed" && guest.stage !== "qr_issued" && guest.stage !== "en_route") {
    return NextResponse.json(
      { error: "Confirmez l’invitation avant de générer son QR Code." },
      { status: 409 },
    );
  }

  const key=await guestPassKey(authorization.client).catch(()=>null);
  if(!key)return NextResponse.json({error:"Signature du pass indisponible."},{status:503});
  const version = randomUUID();
  const issuedAt = new Date().toISOString();
  const { data: updated, error: updateError } = await authorization.client
    .from("production_guests")
    .update({
      qr_version: version,
      qr_issued_at: issuedAt,
      stage: guest.stage === "confirmed" ? "qr_issued" : guest.stage,
      updated_at: issuedAt,
    })
    .eq("id", params.guestId)
    .eq("stage", guest.stage)
    .is("archived_at", null)
    .select("id")
    .maybeSingle();
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
  if (!updated) {
    return NextResponse.json(
      { error: "Le statut de l’invité a changé. Actualisez la liste." },
      { status: 409 },
    );
  }

  try {
    const token = createGuestQrToken(guest.id, version,undefined,key);
    return NextResponse.json({
      token,
      guestReference: guest.guest_reference,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Impossible de générer le QR Code." },
      { status: 503 },
    );
  }
}
