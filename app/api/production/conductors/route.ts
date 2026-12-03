import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { hasBusinessRole } from "@/lib/types";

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
    .select("id, name, air_date, created_at, updated_at")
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
    Object.keys(body).some((key) => key !== "name" && key !== "airDate" && key !== "sourceConductorId") ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.trim().length > 120 ||
    !isIsoDate(body.airDate) ||
    (body.sourceConductorId !== undefined && (typeof body.sourceConductorId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.sourceConductorId)))
  ) {
    return NextResponse.json(
      { error: "Un nom de conducteur et une date de diffusion valides sont obligatoires." },
      { status: 400 },
    );
  }

  if (typeof body.sourceConductorId === "string") {
    const canDuplicate = authorization.appRole === "admin" ||
      hasBusinessRole(authorization.roleMetiers, "directeur_information") ||
      hasBusinessRole(authorization.roleMetiers, "redacteur_en_chef") ||
      hasBusinessRole(authorization.roleMetiers, "chef_edition");
    if (!canDuplicate) return NextResponse.json({ error: "Action réservée aux responsables d’édition." }, { status: 403 });
    const { data, error } = await authorization.client.rpc("duplicate_production_conductor", {
      p_source_id: body.sourceConductorId,
      p_air_date: body.airDate,
      p_actor: authorization.userId,
    });
    if (error) {
      const status = error.code === "23505" ? 409 : error.code === "P0002" ? 404 : error.code === "PGRST202" || error.code === "42883" ? 503 : 500;
      return NextResponse.json({ error: status === 409 ? "Cette édition existe déjà." : status === 404 ? "Conducteur source introuvable." : status === 503 ? "Le module de duplication nécessite la migration de base 0016." : "La duplication a échoué." }, { status });
    }
    return NextResponse.json({ conductor: data }, { status: 201 });
  }

  const { data, error } = await authorization.client
    .from("production_conductors")
    .insert({
      name: body.name.trim(),
      air_date: body.airDate,
      created_by: authorization.userId,
    })
    .select("id, name, air_date, created_at, updated_at")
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
