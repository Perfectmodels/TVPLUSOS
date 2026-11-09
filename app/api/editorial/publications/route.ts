import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { DIGITAL_PLATFORMS, isDigitalValue, PUBLICATION_STATUSES } from "@/lib/digital";
import { hasBusinessRole } from "@/lib/types";
import { notifyUsers } from "@/lib/notifications";
import { DIGITAL_CHECKS, DIGITAL_TRANSITIONS } from "@/lib/digital-workflow";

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
    .select("id, event_id, subject_id, platform, title, body, status, scheduled_at, validated_by, validated_at, published_at, published_url, review_note, created_by, created_at, updated_at", { count: "exact" })
    .is("archived_at", null)
    .order("scheduled_at", { ascending: true, nullsFirst: false })
    .limit(200);
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers) && hasBusinessRole(authorization.roleMetiers, "community_manager")) {
    query = query.eq("created_by", authorization.userId);
  }
  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ publications: data ?? [], total: count ?? 0 }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "digital");
  if ("response" in authorization) return authorization.response;
  const mayDraft = canManageEditorial(authorization.appRole, authorization.roleMetiers) || hasBusinessRole(authorization.roleMetiers, "community_manager");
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
      .select("id, editorial_event_id, workflow_state")
      .eq("id", body.subjectId)
      .is("archived_at", null)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!subject) return NextResponse.json({ error: "Le sujet associé est introuvable." }, { status: 404 });
    if (!["livre", "diffuse"].includes(subject.workflow_state)) return NextResponse.json({ error: "Seuls les sujets livrés ou diffusés peuvent être adaptés au digital." }, { status: 409 });
    if (eventId && subject.editorial_event_id && eventId !== subject.editorial_event_id) {
      return NextResponse.json({ error: "La publication et le sujet doivent concerner le même événement." }, { status: 400 });
    }
    eventId = eventId ?? subject.editorial_event_id;
  }
  if (eventId) {
    const { data: editorialEvent, error } = await authorization.client
      .from("editorial_events")
      .select("id, status")
      .eq("id", eventId)
      .is("archived_at", null)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!editorialEvent) return NextResponse.json({ error: "L’événement associé est introuvable." }, { status: 404 });
    if (!["valide", "actif", "en_suivi"].includes(editorialEvent.status)) return NextResponse.json({ error: "La source éditoriale doit être validée avant son adaptation." }, { status: 409 });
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
  if (!isRecord(body) || Object.keys(body).some((key) => !["publicationId", "title", "body", "scheduledAt", "status", "publishedUrl", "reviewNote", "manualConfirmation", "validationChecks"].includes(key)) || typeof body.publicationId !== "string" || !UUID.test(body.publicationId)) {
    return NextResponse.json({ error: "Les modifications de la publication sont invalides." }, { status: 400 });
  }

  const manager = canManageEditorial(authorization.appRole, authorization.roleMetiers);
  const ownedPublisher = hasBusinessRole(authorization.roleMetiers, "community_manager");
  if (!manager && !ownedPublisher) return NextResponse.json({ error: "Vous ne pouvez pas modifier cette publication." }, { status: 403 });
  const allowed = manager
    ? new Set(["title", "body", "scheduledAt", "status", "publishedUrl", "reviewNote", "manualConfirmation", "validationChecks"])
    : new Set(["title", "body", "scheduledAt", "status"]);
  if (Object.keys(body).some((key) => key !== "publicationId" && !allowed.has(key))) {
    return NextResponse.json({ error: "Vous ne pouvez pas modifier ces champs." }, { status: 403 });
  }

  const { data: current, error: currentError } = await authorization.client
    .from("editorial_publications")
    .select("id, title, body, status, created_by, scheduled_at, published_url, updated_at")
    .eq("id", body.publicationId)
    .is("archived_at", null)
    .maybeSingle();
  if (currentError) return NextResponse.json({ error: currentError.message }, { status: 500 });
  if (!current) return NextResponse.json({ error: "Cette publication est introuvable." }, { status: 404 });
  if (!manager && current.created_by !== authorization.userId) {
    return NextResponse.json({ error: "Vous ne pouvez modifier que vos propres brouillons." }, { status: 403 });
  }
  const editsContent = (typeof body.title === "string" && body.title.trim() !== current.title) || (typeof body.body === "string" && body.body.trim() !== current.body);
  if (editsContent && body.status !== undefined) return NextResponse.json({ error: "Enregistrez le texte séparément avant de changer son statut." }, { status: 409 });
  if (editsContent && ["publiee", "archivee"].includes(current.status)) return NextResponse.json({ error: "Un contenu publié ne peut plus être modifié dans ce suivi." }, { status: 409 });
  if (!manager && !["brouillon", "en_preparation", "refusee"].includes(current.status)) return NextResponse.json({ error: "Seuls vos brouillons et contenus à reprendre peuvent être modifiés." }, { status: 403 });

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
    if (!manager && !CAN_DRAFT.includes(body.status as typeof CAN_DRAFT[number])) {
      return NextResponse.json({ error: "La validation et la publication sont réservées à un responsable éditorial." }, { status: 403 });
    }
    if (!DIGITAL_TRANSITIONS[current.status]?.includes(body.status)) {
      return NextResponse.json({ error: "Cette transition de publication n’est pas autorisée." }, { status: 409 });
    }
    if (body.status === "programmee" && !(body.scheduledAt === undefined ? current.scheduled_at : body.scheduledAt)) {
      return NextResponse.json({ error: "Une date de programmation est nécessaire avant de programmer." }, { status: 400 });
    }
    changes.status = body.status;
    if (body.status === "validee") {
      if (!Array.isArray(body.validationChecks) || body.validationChecks.length !== DIGITAL_CHECKS.length || !DIGITAL_CHECKS.every((check) => (body.validationChecks as unknown[]).includes(check.key))) return NextResponse.json({ error: "Les sept contrôles doivent être attestés avant validation." }, { status: 400 });
      changes.validated_by = authorization.userId;
      changes.validated_at = new Date().toISOString();
      changes.review_note = `Contrôles attestés : ${DIGITAL_CHECKS.map((check) => check.label).join(" ; ")}`;
    }
    if (body.status === "refusee") {
      changes.review_note = typeof body.reviewNote === "string" ? body.reviewNote.trim().slice(0, 2000) : "";
    }
    if (body.status === "publiee") {
      const publicUrl = typeof body.publishedUrl === "string" ? body.publishedUrl.trim() : current.published_url;
      if (body.manualConfirmation !== true || !publicUrl || !validHttpUrl(publicUrl)) return NextResponse.json({ error: "Un lien public valide et une confirmation manuelle de publication sont obligatoires." }, { status: 400 });
      if (editsContent) return NextResponse.json({ error: "Validez le texte modifié avant de confirmer sa publication." }, { status: 409 });
      changes.published_at = new Date().toISOString();
    }
    if (body.status === "archivee") changes.archived_at = new Date().toISOString();
  }
  if (body.publishedUrl !== undefined) {
    if (typeof body.publishedUrl !== "string" || body.publishedUrl.length > 2048 || !validHttpUrl(body.publishedUrl)) {
      return NextResponse.json({ error: "Le lien de publication doit être une URL HTTP ou HTTPS." }, { status: 400 });
    }
    changes.published_url = body.publishedUrl.trim();
  }
  if (body.reviewNote !== undefined && body.status !== "validee") {
    if (typeof body.reviewNote !== "string" || body.reviewNote.length > 2000) return NextResponse.json({ error: "La note de validation est trop longue." }, { status: 400 });
    changes.review_note = body.reviewNote.trim();
  }
  if (Object.keys(changes).length === 1) return NextResponse.json({ error: "Aucune modification à enregistrer." }, { status: 400 });
  if (editsContent && ["validee", "programmee", "a_valider"].includes(current.status)) {
    changes.status = "a_valider";
    changes.validated_by = null;
    changes.validated_at = null;
  }
  if (body.scheduledAt === null && current.status === "programmee" && !changes.status) return NextResponse.json({ error: "Une publication programmée doit conserver sa date." }, { status: 400 });

  const { data, error } = await authorization.client
    .from("editorial_publications")
    .update(changes)
    .eq("id", body.publicationId)
    .eq("updated_at", current.updated_at)
    .is("archived_at", null)
    .select("id, event_id, subject_id, platform, title, body, status, scheduled_at, validated_by, validated_at, published_at, published_url, review_note, created_by, created_at, updated_at")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "La publication a été modifiée par un autre utilisateur. Actualisez puis réessayez." }, { status: 409 });
  if (body.status === "a_valider") {
    const { data: editors, error: editorsError } = await authorization.client
      .from("profiles")
      .select("id")
      .neq("role", "en_attente")
      .overlaps("role_metiers", ["directeur_information", "redacteur_en_chef", "chef_edition"]);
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
