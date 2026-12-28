import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageDigital } from "@/lib/editorial";
import { DIGITAL_PLATFORMS, isDigitalValue, PUBLICATION_STATUSES } from "@/lib/digital";
import { hasBusinessRole } from "@/lib/types";
import { notifyUsers } from "@/lib/notifications";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CAN_DRAFT = ["brouillon", "en_preparation", "a_valider"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateTime(value: unknown) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}

function validHttpUrl(value: string) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch { return false; }
}

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "digital");
  if ("response" in authorization) return authorization.response;

  let query = authorization.client
    .from("editorial_publications")
    .select("id, event_id, subject_id, platform, title, body, status, scheduled_at, validated_by, validated_at, published_at, published_url, review_note, created_by, created_at, updated_at")
    .is("archived_at", null)
    .order("scheduled_at", { ascending: true, nullsFirst: false })
    .limit(200);
  if (!canManageDigital(authorization.appRole, authorization.roleMetiers)) {
    query = query.eq("created_by", authorization.userId);
  }
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ publications: data ?? [] });
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "digital");
  if ("response" in authorization) return authorization.response;
  const mayDraft = canManageDigital(authorization.appRole, authorization.roleMetiers) || hasBusinessRole(authorization.roleMetiers, "community_manager");
  if (!mayDraft) return NextResponse.json({ error: "La préparation des publications est réservée à l’équipe éditoriale et numérique." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["eventId", "subjectId", "platform", "title", "body", "scheduledAt"].includes(key)) ||
    (body.eventId !== undefined && body.eventId !== null && (typeof body.eventId !== "string" || !UUID.test(body.eventId))) ||
    (body.subjectId !== undefined && body.subjectId !== null && (typeof body.subjectId !== "string" || !UUID.test(body.subjectId))) ||
    (!body.eventId && !body.subjectId) ||
    !isDigitalValue(DIGITAL_PLATFORMS, body.platform) ||
    typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 200 ||
    (body.body !== undefined && (typeof body.body !== "string" || body.body.length > 12000)) ||
    (body.scheduledAt !== undefined && body.scheduledAt !== null && !isDateTime(body.scheduledAt))
  ) {
    return NextResponse.json({ error: "Les informations de la publication sont invalides." }, { status: 400 });
  }

  let eventId = typeof body.eventId === "string" ? body.eventId : null;
  if (typeof body.subjectId === "string") {
    const { data: subject, error } = await authorization.client
      .from("production_subjects")
      .select("id, editorial_event_id")
      .eq("id", body.subjectId)
      .is("archived_at", null)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!subject) return NextResponse.json({ error: "Le sujet associé est introuvable." }, { status: 404 });
    if (eventId && subject.editorial_event_id && eventId !== subject.editorial_event_id) {
      return NextResponse.json({ error: "La publication et le sujet doivent concerner le même événement." }, { status: 400 });
    }
    eventId = eventId ?? subject.editorial_event_id;
  }
  if (eventId) {
    const { data: editorialEvent, error } = await authorization.client
      .from("editorial_events")
      .select("id")
      .eq("id", eventId)
      .is("archived_at", null)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!editorialEvent) return NextResponse.json({ error: "L’événement associé est introuvable." }, { status: 404 });
  }

  const { data, error } = await authorization.client
    .from("editorial_publications")
    .insert({
      event_id: eventId,
      subject_id: typeof body.subjectId === "string" ? body.subjectId : null,
      platform: body.platform,
      title: body.title.trim(),
      body: typeof body.body === "string" ? body.body.trim() : "",
      scheduled_at: typeof body.scheduledAt === "string" ? body.scheduledAt : null,
      created_by: authorization.userId,
      updated_by: authorization.userId,
    })
    .select("id, event_id, subject_id, platform, title, body, status, scheduled_at, validated_by, validated_at, published_at, published_url, review_note, created_by, created_at, updated_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ publication: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authorization = await authorizeProduction(request, "digital");
  if ("response" in authorization) return authorization.response;
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body) || Object.keys(body).some((key) => !["publicationId", "title", "body", "scheduledAt", "status", "publishedUrl", "reviewNote"].includes(key)) || typeof body.publicationId !== "string" || !UUID.test(body.publicationId)) {
    return NextResponse.json({ error: "Les modifications de la publication sont invalides." }, { status: 400 });
  }

  const manager = canManageDigital(authorization.appRole, authorization.roleMetiers);
  const ownedPublisher = hasBusinessRole(authorization.roleMetiers, "community_manager");
  if (!manager && !ownedPublisher) return NextResponse.json({ error: "Vous ne pouvez pas modifier cette publication." }, { status: 403 });
  const allowed = manager
    ? new Set(["title", "body", "scheduledAt", "status", "publishedUrl", "reviewNote"])
    : new Set(["title", "body", "scheduledAt", "status","publishedUrl"]);
  if (Object.keys(body).some((key) => key !== "publicationId" && !allowed.has(key))) {
    return NextResponse.json({ error: "Vous ne pouvez pas modifier ces champs." }, { status: 403 });
  }

  const { data: current, error: currentError } = await authorization.client
    .from("editorial_publications")
    .select("id, title, status, created_by, scheduled_at")
    .eq("id", body.publicationId)
    .is("archived_at", null)
    .maybeSingle();
  if (currentError) return NextResponse.json({ error: currentError.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "Cette publication est introuvable." }, { status: 404 });
  if (!manager && current.created_by !== authorization.userId) {
    return NextResponse.json({ error: "Vous ne pouvez modifier que vos propres brouillons." }, { status: 403 });
  }

  const recording=!manager&&ownedPublisher&&["validee","programmee","publiee"].includes(current.status);
  if(!manager&&recording&&["title","body","scheduledAt"].some(k=>body[k]!==undefined))return NextResponse.json({error:"Le texte validé ne peut pas être modifié."},{status:403});
  if(!manager&&body.publishedUrl!==undefined&&!recording)return NextResponse.json({error:"Le contenu doit d’abord être validé."},{status:403});
  if(!manager&&body.status==="publiee"&&(!recording||typeof body.publishedUrl!=="string"||!body.publishedUrl.trim()))return NextResponse.json({error:"Renseignez le lien de la publication validée."},{status:400});
  const changes: Record<string, unknown> = { updated_by: authorization.userId };
  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 200) {
      return NextResponse.json({ error: "Le titre est invalide." }, { status: 400 });
    }
    changes.title = body.title.trim();
  }
  if (body.body !== undefined) {
    if (typeof body.body !== "string" || body.body.length > 12000) return NextResponse.json({ error: "Le texte est invalide." }, { status: 400 });
    changes.body = body.body.trim();
  }
  if (body.scheduledAt !== undefined) {
    if (body.scheduledAt !== null && !isDateTime(body.scheduledAt)) return NextResponse.json({ error: "La date de programmation est invalide." }, { status: 400 });
    changes.scheduled_at = body.scheduledAt;
  }
  if (body.status !== undefined) {
    if (!isDigitalValue(PUBLICATION_STATUSES, body.status)) return NextResponse.json({ error: "Le statut de publication est invalide." }, { status: 400 });
    if (!manager && !(recording&&body.status==="publiee") && !CAN_DRAFT.includes(body.status as typeof CAN_DRAFT[number])) {
      return NextResponse.json({ error: "La validation et la publication sont réservées à un responsable éditorial." }, { status: 403 });
    }
    const transitions: Record<string, readonly string[]> = {
      brouillon: ["en_preparation", "a_valider"],
      en_preparation: ["brouillon", "a_valider"],
      a_valider: ["validee", "refusee", "brouillon"],
      validee: ["programmee", "publiee", "archivee"],
      programmee: ["publiee", "a_valider", "archivee"],
      publiee: ["archivee"],
      refusee: ["brouillon"],
      archivee: [],
    };
    if (!transitions[current.status]?.includes(body.status)) {
      return NextResponse.json({ error: "Cette transition de publication n’est pas autorisée." }, { status: 409 });
    }
    if (body.status === "programmee" && !(typeof body.scheduledAt === "string" || current.scheduled_at)) {
      return NextResponse.json({ error: "Une date de programmation est nécessaire avant de programmer." }, { status: 400 });
    }
    changes.status = body.status;
    if (body.status === "validee") {
      changes.validated_by = authorization.userId;
      changes.validated_at = new Date().toISOString();
      changes.review_note = "";
    }
    if (body.status === "refusee") {
      changes.review_note = typeof body.reviewNote === "string" ? body.reviewNote.trim().slice(0, 2000) : "";
    }
    if (body.status === "publiee") changes.published_at = new Date().toISOString();
    if (body.status === "archivee") changes.archived_at = new Date().toISOString();
  }
  if (body.publishedUrl !== undefined) {
    if (typeof body.publishedUrl !== "string" || body.publishedUrl.length > 2048 || !validHttpUrl(body.publishedUrl)) {
      return NextResponse.json({ error: "Le lien de publication doit être une URL HTTP ou HTTPS." }, { status: 400 });
    }
    changes.published_url = body.publishedUrl.trim();
  }
  if (body.reviewNote !== undefined) {
    if (typeof body.reviewNote !== "string" || body.reviewNote.length > 2000) return NextResponse.json({ error: "La note de validation est trop longue." }, { status: 400 });
    changes.review_note = body.reviewNote.trim();
  }
  if (Object.keys(changes).length === 1) return NextResponse.json({ error: "Aucune modification à enregistrer." }, { status: 400 });

  const { data, error } = await authorization.client
    .from("editorial_publications")
    .update(changes)
    .eq("id", body.publicationId)
    .eq("status",current.status)
    .is("archived_at", null)
    .select("id, event_id, subject_id, platform, title, body, status, scheduled_at, validated_by, validated_at, published_at, published_url, review_note, created_by, created_at, updated_at")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Cette publication est introuvable." }, { status: 404 });
  if (body.status === "a_valider") {
    const { data: editors, error: editorsError } = await authorization.client
      .from("profiles")
      .select("id")
      .neq("role", "en_attente")
      .overlaps("role_metiers", ["directeur_information", "redacteur_en_chef", "chef_edition","chef_service_web"]);
    if (!editorsError) {
      await notifyUsers(
        authorization.client,
        (editors ?? []).map((profile) => profile.id),
        authorization.userId,
        "publication",
        "publication",
        data.id,
        "Publication à valider",
        data.title,
      );
    }
  } else if ((body.status === "validee" || body.status === "refusee") && current.created_by) {
    await notifyUsers(
      authorization.client,
      [current.created_by],
      authorization.userId,
      "publication",
      "publication",
      data.id,
      body.status === "validee" ? "Publication validée" : "Publication à reprendre",
      data.title,
    );
  }
  return NextResponse.json({ publication: data });
}
