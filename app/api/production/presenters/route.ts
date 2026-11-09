import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { hasBusinessRole, normalizeRoleMetiers } from "@/lib/types";

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "writing");
  if ("response" in authorization) return authorization.response;
  if (!canManageEditorial(authorization.appRole, authorization.roleMetiers)) {
    return NextResponse.json({ error: "La liste des présentateurs est réservée à la direction éditoriale." }, { status: 403 });
  }

  const { data, error } = await authorization.client
    .from("profiles")
    .select("id, nom, role, role_metier, role_metiers")
    .neq("role", "en_attente")
    .order("nom");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    presenters: (data ?? [])
      .filter((profile) => hasBusinessRole(
        normalizeRoleMetiers(profile.role_metiers, profile.role_metier),
        "presentateur",
      ))
      .map((profile) => ({ id: profile.id, nom: profile.nom })),
  });
}
