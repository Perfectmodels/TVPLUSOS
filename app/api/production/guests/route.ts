import {withActionFeedback} from "@/lib/server-action-feedback";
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
  const manage=canManageGuests(authorization.appRole,authorization.roleMetiers);
  const table=authorization.client.from("production_guests");
  let query = (manage ? table.select("id, speaker_id, conductor_id, guest_reference, name, show_name, air_date, stage, confirmed_at, qr_issued_at, created_at, sms_invitation_status, sms_invitation_accepted_at,email,phone") : table.select("id, speaker_id, conductor_id, guest_reference, name, show_name, air_date, stage, confirmed_at, qr_issued_at, created_at, sms_invitation_status, sms_invitation_accepted_at"))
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
  const ids=(data??[]).map(g=>g.id);
  const links=ids.length?await authorization.client.from("production_guest_invitation_links").select("guest_id,response").in("guest_id",ids):{data:[],error:null};
  if(links.error)return NextResponse.json({error:"Suivi des confirmations indisponible."},{status:503});
  const responses=new Map((links.data??[]).map(l=>[l.guest_id,l.response]));
  return NextResponse.json({ guests:(data??[]).map(g=>({...g,invitation_response:responses.get(g.id)??null})) },{headers:{"Cache-Control":"private,no-store"}});
}

async function handlePOST(request: Request) {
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
      (key) => !["name", "email", "phone", "showName", "airDate","speakerId","conductorId"].includes(key),
    ) ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.trim().length > 120 ||
    typeof body.email !== "string" ||
    body.email.trim().length > 320 ||
    !!body.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ||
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

  const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  const invalid=(error:string)=>NextResponse.json({error},{status:400});
  let name=body.name.trim(),show=typeof body.showName==="string"?body.showName.trim():"";
  // Linked bookings use the current directory contact, not arbitrary client-supplied coordinates.
  let email=body.email.trim().toLowerCase(),phone=typeof body.phone==="string"?body.phone.trim():"";
  if(body.speakerId){
    if(typeof body.speakerId!=="string"||!uuid.test(body.speakerId))return invalid("Intervenant invalide.");
    const {data:speaker}=await authorization.client.from("tv_speakers").select("name,email,phone").eq("id",body.speakerId).maybeSingle();
    if(!speaker||speaker.name!==name)return invalid("Sélectionnez à nouveau la fiche.");
    name=speaker.name;
    email=(speaker.email||"").trim().toLowerCase();
    phone=(speaker.phone||"").trim();
  }
  if(body.conductorId){
    if(typeof body.conductorId!=="string"||!uuid.test(body.conductorId))return invalid("Édition invalide.");
    const {data:edition}=await authorization.client.from("production_conductors").select("name").eq("id",body.conductorId).eq("air_date",body.airDate).is("archived_at",null).maybeSingle();
    if(!edition)return invalid("Édition indisponible pour cette date.");
    show=edition.name;
  }
  const { data, error } = await authorization.client
    .from("production_guests")
    .insert({
      name, speaker_id:body.speakerId||null, conductor_id:body.conductorId||null,
      email, phone,
      show_name: show,
      air_date: body.airDate,
      invited_by: authorization.userId,
    })
    .select("id, speaker_id, conductor_id, guest_reference, name, email, phone, show_name, air_date, stage, confirmed_at, qr_issued_at, created_at, sms_invitation_status, sms_invitation_accepted_at")
    .single();

  if(error?.code==="23505")return NextResponse.json({error:"Cet intervenant a déjà un parcours pour cette édition."},{status:409});
  if(error)return NextResponse.json({error:"Impossible de créer le parcours."},{status:500});
  return NextResponse.json({ guest: data }, { status: 201 });
}

export const POST=withActionFeedback(handlePOST,()=>"Parcours de l’intervenant enregistré");

