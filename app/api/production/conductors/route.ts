import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { hasBusinessRole, normalizeRoleMetiers } from "@/lib/types";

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
    .select("id, name, air_date, presenter_id, created_at, updated_at")
    .is("archived_at", null)
    .order("air_date", { ascending: false })
    .limit(100);
  const canReviewAll = canManageEditorial(authorization.appRole, authorization.roleMetiers) ||
    hasBusinessRole(authorization.roleMetiers, "president_directeur_general");
  const isReporter = hasBusinessRole(authorization.roleMetiers, "journaliste") ||
    hasBusinessRole(authorization.roleMetiers, "correspondant");
  const isPresenter = hasBusinessRole(authorization.roleMetiers, "presentateur");
  if (!canReviewAll && (isReporter || isPresenter)) {
    const assignedConductorIds = new Set<string>();
    if (isPresenter) {
      const { data, error } = await authorization.client
        .from("production_conductors")
        .select("id")
        .eq("presenter_id", authorization.userId)
        .is("archived_at", null);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      for (const conductor of data ?? []) assignedConductorIds.add(conductor.id);
    }
    if (isReporter) {
      const { data, error } = await authorization.client
        .from("production_subjects")
        .select("conductor_id")
        .eq("jri_id", authorization.userId)
        .is("archived_at", null);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      for (const assignment of data ?? []) assignedConductorIds.add(assignment.conductor_id);
    }
    if (!assignedConductorIds.size) return NextResponse.json({ conductors: [] });
    query = query.in("id", Array.from(assignedConductorIds));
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
    Object.keys(body).some((key) => !["name", "airDate", "presenterId"].includes(key)) ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.trim().length > 120 ||
    !isIsoDate(body.airDate) ||
    (body.presenterId !== undefined && body.presenterId !== null &&
      (typeof body.presenterId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.presenterId)))
  ) {
    return NextResponse.json(
      { error: "Un nom de conducteur et une date de diffusion valides sont obligatoires." },
      { status: 400 },
    );
  }

  if (body.presenterId !== undefined && !canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "Seule la direction éditoriale peut affecter un présentateur." }, { status: 403 });
  }
  if (typeof body.presenterId === "string") {
    const { data: profile, error } = await authorization.client
      .from("profiles")
      .select("id, role_metier, role_metiers")
      .neq("role", "en_attente")
      .eq("id", body.presenterId)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!profile || !hasBusinessRole(
      normalizeRoleMetiers(profile.role_metiers, profile.role_metier),
      "presentateur",
    )) {
      return NextResponse.json({ error: "Le compte sélectionné n’a pas la fonction Présentateur." }, { status: 400 });
    }
  }

  const { data, error } = await authorization.client
    .from("production_conductors")
    .insert({
      name: body.name.trim(),
      air_date: body.airDate,
      presenter_id: typeof body.presenterId === "string" ? body.presenterId : null,
      created_by: authorization.userId,
    })
    .select("id, name, air_date, presenter_id, created_at, updated_at")
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return NextResponse.json(
      {
        error:
          error.code === "23505"
            ? "Un conducteur portant ce nom existe déjà pour cette date."
            : error.message,
      },
      { status },
    );
  }
  return NextResponse.json({ conductor: data }, { status: 201 });
}
