import { NextResponse } from "next/server";
import { authorizeUser } from "@/lib/admin-api";
import { isRoleKey } from "@/lib/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canManageMembers(role: string) {
  return role === "admin" || role === "rh";
}

export async function POST(request: Request) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (!canManageMembers(authorization.appRole)) {
    return NextResponse.json({ error: "La gestion des équipes est réservée aux administrateurs et aux RH." }, { status: 403 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !["nom", "email", "telephone", "role"].includes(key)) ||
    typeof body.nom !== "string" || !body.nom.trim() || body.nom.trim().length > 120 ||
    typeof body.email !== "string" || body.email.trim().length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ||
    (body.telephone !== undefined && (typeof body.telephone !== "string" || body.telephone.length > 40)) ||
    !isRoleKey(body.role)
  ) {
    return NextResponse.json({ error: "Les informations du membre sont invalides." }, { status: 400 });
  }

  const { data, error } = await authorization.client
    .from("membres")
    .insert({
      nom: body.nom.trim(),
      email: body.email.trim().toLowerCase(),
      telephone: typeof body.telephone === "string" ? body.telephone.trim() : "",
      role: body.role,
      statut: "actif",
    })
    .select("id, nom, email, telephone, role, statut")
    .single();
  if (error) {
    return NextResponse.json(
      { error: error.code === "23505" ? "Cette adresse e-mail est déjà utilisée." : error.message },
      { status: error.code === "23505" ? 409 : 500 },
    );
  }
  await authorization.client.from("activity_log").insert({
    actor_id: authorization.userId,
    role_key: data.role,
    entity_id: data.id,
    action: "create",
    summary: `Ajout du membre ${data.nom}`,
  });
  return NextResponse.json({ member: data }, { status: 201 });
}
