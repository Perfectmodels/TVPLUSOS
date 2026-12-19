import {guestPassKey} from "@/lib/guest-pass-key";
import { NextResponse } from "next/server";
import { authorizeGuestStation } from "@/lib/admin-api";
import { verifyGuestQrToken } from "@/lib/guest-qr";
import { GUEST_STAGES, isGuestStation } from "@/lib/production";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body) || !isGuestStation(body.station)) {
    return NextResponse.json({ error: "Le poste de scan est invalide." }, { status: 400 });
  }
  const authorization = await authorizeGuestStation(request, body.station);
  if ("response" in authorization) return authorization.response;

  let claims: ReturnType<typeof verifyGuestQrToken>;
  try {
    claims = verifyGuestQrToken(body.token,await guestPassKey(authorization.client));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "La configuration QR est indisponible." },
      { status: 503 },
    );
  }
  if (!claims) {
    return NextResponse.json({ error: "QR Code invalide ou expiré." }, { status: 401 });
  }
  const { data: guest, error: guestError } = await authorization.client
    .from("production_guests")
    .select("id, name, stage, qr_version")
    .eq("id", claims.sub)
    .is("archived_at", null)
    .maybeSingle();
  if (guestError) return NextResponse.json({ error: guestError.message }, { status: 500 });
  if (!guest || guest.qr_version !== claims.jti) {
    return NextResponse.json({ error: "Ce QR Code a été remplacé ou révoqué." }, { status: 401 });
  }

  const { data, error } = await authorization.client.rpc("scan_production_guest", {
    p_guest_id: guest.id,
    p_station: body.station,
    p_actor: authorization.userId,
  });
  if (error) {
    if (error.code === "23514") {
      const { data: currentGuest, error: currentError } = await authorization.client
        .from("production_guests")
        .select("id, name, stage")
        .eq("id", guest.id)
        .is("archived_at", null)
        .maybeSingle();
      if (currentError) return NextResponse.json({ error: currentError.message }, { status: 500 });
      const stageIndex = currentGuest ? GUEST_STAGES.findIndex((item) => item.value === currentGuest.stage) : -1;
      const stationPassed =
        (body.station === "accueil" && stageIndex >= GUEST_STAGES.findIndex((item) => item.value === "arrived")) ||
        (body.station === "maquillage" && stageIndex >= GUEST_STAGES.findIndex((item) => item.value === "makeup_2")) ||
        (body.station === "plateau" && stageIndex >= GUEST_STAGES.findIndex((item) => item.value === "on_stage"));
      const { data: previousScans, error: scansError } = await authorization.client
        .from("production_guest_scans")
        .select("scan_number")
        .eq("guest_id", guest.id)
        .eq("station", body.station);
      if (scansError) return NextResponse.json({ error: scansError.message }, { status: 500 });
      const requiredScans = body.station === "maquillage" ? 2 : 1;
      if (currentGuest && stationPassed && (previousScans ?? []).length >= requiredScans) {
        return NextResponse.json({
          guest: { id: currentGuest.id, name: currentGuest.name, stage: currentGuest.stage },
          station: body.station,
          alreadyScanned: true,
        });
      }
    }
    const status = error.code === "P0002" ? 404 : error.code === "23514" ? 409 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
  if (!isRecord(data) || typeof data.id !== "string" || typeof data.stage !== "string") {
    return NextResponse.json(
      { error: "Le serveur n’a pas confirmé le passage de l’invité." },
      { status: 500 },
    );
  }
  return NextResponse.json({
    guest: { id: data.id, name: guest.name, stage: data.stage },
    station: body.station,
    alreadyScanned: false,
  });
}
