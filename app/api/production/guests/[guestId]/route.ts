import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageGuests, canAdvanceGuest, isGuestStage } from "@/lib/production";
import {workDay} from "@/lib/newsroom";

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
    !Object.prototype.hasOwnProperty.call(TRANSITIONS,body.action)
  ) {
    return NextResponse.json({ error: "L’étape demandée est invalide." }, { status: 400 });
  }
  if(!canAdvanceGuest(authorization.appRole,authorization.roleMetiers,body.action))return NextResponse.json({error:"Cette étape du parcours n’est pas autorisée pour votre poste."},{status:403});
  const manage=canManageGuests(authorization.appRole,authorization.roleMetiers);
  const transition = TRANSITIONS[body.action as keyof typeof TRANSITIONS];
  if (!isGuestStage(transition.from) || !isGuestStage(transition.to)) {
    return NextResponse.json({ error: "L’étape demandée est invalide." }, { status: 400 });
  }

  if(body.action==="confirm"){
    const created=await authorization.client.rpc("create_guest_confirmation_link",{p_guest:params.guestId,p_actor:authorization.userId});
    if(created.error||!created.data?.token)return NextResponse.json({error:"Lien de confirmation indisponible."},{status:409});
    if(created.data.response!=="pending")return NextResponse.json({error:"Ce lien a déjà reçu une réponse. Actualisez le booking."},{status:409});
    const response=await authorization.client.rpc("respond_guest_confirmation",{p_token:created.data.token,p_confirm:true});
    if(response.error||response.data!=="confirmed")return NextResponse.json({error:"Confirmation non enregistrée."},{status:409});
    const guest=await authorization.client.from("production_guests").select("id,guest_reference,name,email,phone,show_name,air_date,stage,confirmed_at,qr_issued_at,created_at,sms_invitation_status,sms_invitation_accepted_at").eq("id",params.guestId).is("archived_at",null).maybeSingle();
    if(guest.error||!guest.data)return NextResponse.json({error:"Confirmation enregistrée, actualisez le booking."},{status:503});
    const end=new Date(guest.data.air_date+"T23:59:59+01:00");
    if(end.getTime()>Date.parse(created.data.expires_at))await authorization.client.from("production_guest_invitation_links").update({expires_at:end.toISOString()}).eq("token",created.data.token).eq("response","confirmed");
    return NextResponse.json({guest:guest.data});
  }
  const changes: Record<string, string> = {
    stage: transition.to,
    updated_at: new Date().toISOString(),
  };

  let query=authorization.client.from("production_guests").update(changes).eq("id",params.guestId).eq("stage",transition.from).is("archived_at",null);
  if(body.action==="ready"||body.action==="finish")query=query.eq("air_date",workDay());
  const {data,error}=await (manage ? query.select("id, guest_reference, name, show_name, air_date, stage, confirmed_at, qr_issued_at, created_at, sms_invitation_status, sms_invitation_accepted_at,email,phone") : query.select("id, guest_reference, name, show_name, air_date, stage, confirmed_at, qr_issued_at, created_at, sms_invitation_status, sms_invitation_accepted_at"))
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

