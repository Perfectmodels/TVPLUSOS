import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { hasBusinessRole } from "@/lib/types";
import { CONDUCTOR_TEMPLATES, buildConductorTemplate } from "@/lib/conductor-templates";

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
  const authorization = await authorizeProduction(request, ["writing", "timeline", "presenter"]);
  if ("response" in authorization) return authorization.response;

  let query = authorization.client
    .from("production_conductors")
    .select("id, name, air_date, created_at, updated_at, target_duration_seconds, template_key, source_conductor_id")
    .is("archived_at", null)
    .order("air_date", { ascending: false })
    .limit(100);
  const canReviewAll = authorization.appRole === "admin" ||
    hasBusinessRole(authorization.roleMetiers, "directeur_information") ||
    hasBusinessRole(authorization.roleMetiers, "redacteur_en_chef") ||
    hasBusinessRole(authorization.roleMetiers, "chef_edition");
  if ((hasBusinessRole(authorization.roleMetiers, "journaliste") || hasBusinessRole(authorization.roleMetiers, "correspondant")) && !canReviewAll) {
    const { data: assignments, error: assignmentError } = await authorization.client
      .from("production_subjects")
      .select("conductor_id")
      .eq("jri_id", authorization.userId)
      .is("archived_at", null);
    if (assignmentError) {
      return NextResponse.json({ error: assignmentError.message }, { status: 500 });
    }
    const assignedConductorIds = Array.from(
      new Set((assignments ?? []).map((assignment) => assignment.conductor_id)),
    );
    if (!assignedConductorIds.length) return NextResponse.json({ conductors: [] });
    query = query.in("id", assignedConductorIds);
  }
  const { data, error } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ conductors: data ?? [] });
}

export async function POST(request: Request) {
  const authorization = await authorizeProduction(request, "writing");
  if ("response" in authorization) return authorization.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["name", "airDate", "sourceConductorId", "templateKey", "targetMinutes", "copyContent"].includes(key)) ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.trim().length > 120 ||
    !isIsoDate(body.airDate) ||
    (body.templateKey !== undefined && (typeof body.templateKey !== "string" || !CONDUCTOR_TEMPLATES.some((item) => item.id === body.templateKey))) ||
    (body.targetMinutes !== undefined && (typeof body.targetMinutes !== "number" || !Number.isInteger(body.targetMinutes) || body.targetMinutes < 10 || body.targetMinutes > 720)) ||
    (body.copyContent !== undefined && typeof body.copyContent !== "boolean") ||
    (body.templateKey !== undefined && body.sourceConductorId !== undefined) ||
    (body.sourceConductorId !== undefined && (typeof body.sourceConductorId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.sourceConductorId)))
  ) {
    return NextResponse.json(
      { error: "Un nom de conducteur et une date de diffusion valides sont obligatoires." },
      { status: 400 },
    );
  }

  const template = CONDUCTOR_TEMPLATES.find((item) => item.id === body.templateKey);
  const minutes = typeof body.targetMinutes === "number" ? body.targetMinutes : template?.minutes;
  const slots = template && minutes !== undefined ? buildConductorTemplate(template.id, minutes) : null;
  const { data, error } = await authorization.client.rpc("create_production_edition", {
    p_name: template?.name ?? body.name.trim(),
    p_air_date: body.airDate,
    p_actor: authorization.userId,
    p_template_key: template?.id ?? null,
    p_target_seconds: minutes !== undefined ? minutes * 60 : null,
    p_slots: slots,
    p_source_id: typeof body.sourceConductorId === "string" ? body.sourceConductorId : null,
    p_copy_content: body.copyContent === true,
  });
  if (error) {
    const status = error.code === "23505" ? 409 : error.code === "P0002" ? 404 :
      error.code === "22023" ? 400 : error.code === "PGRST202" || error.code === "42883" ? 503 : 500;
    return NextResponse.json({ error: status === 409 ? "Une édition de cette émission existe déjà à cette date. Choisissez une autre date." :
      status === 404 ? "Conducteur source introuvable." : status === 400 ? "Modèle ou durée invalide." :
      status === 503 ? "Le module nécessite la migration 0022." : "La création de l’édition a échoué ; aucune copie partielle n’est conservée." }, { status });
  }
  return NextResponse.json({ conductor: data }, { status: 201 });
}
