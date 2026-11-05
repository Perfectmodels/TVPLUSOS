import { NextResponse } from "next/server";
import { authorizeUser } from "@/lib/admin-api";
import { isRoleKey, type Statut } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES: readonly Statut[] = ["actif", "conge", "inactif"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canManageMembers(role: string) {
  return role === "admin" || role === "rh";
}

export async function PATCH(request: Request, { params }: { params: { memberId: string } }) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (!canManageMembers(authorization.appRole)) {
    return NextResponse.json({ error: "La gestion des équipes est réservée aux administrateurs et aux RH." }, { status: 403 });
  }
  if (!UUID.test(params.memberId)) return NextResponse.json({ error: "Ce membre est introuvable." }, { status: 404 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body) || !Object.keys(body).length || Object.keys(body).some((key) => !["nom", "email", "telephone", "role", "statut"].includes(key))) {
    return NextResponse.json({ error: "Les modifications du membre sont invalides." }, { status: 400 });
  }
  const changes: Record<string, unknown> = {};
  if (body.nom !== undefined) {
    if (typeof body.nom !== "string" || !body.nom.trim() || body.nom.trim().length > 120) return NextResponse.json({ error: "Le nom est invalide." }, { status: 400 });
    changes.nom = body.nom.trim();
  }
  if (body.email !== undefined) {
    if (typeof body.email !== "string" || body.email.trim().length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) return NextResponse.json({ error: "L’adresse e-mail est invalide." }, { status: 400 });
    changes.email = body.email.trim().toLowerCase();
  }
  if (body.telephone !== undefined) {
    if (typeof body.telephone !== "string" || body.telephone.length > 40) return NextResponse.json({ error: "Le téléphone est invalide." }, { status: 400 });
    changes.telephone = body.telephone.trim();
  }
  if (body.role !== undefined) {
    if (!isRoleKey(body.role)) return NextResponse.json({ error: "La fonction sélectionnée est invalide." }, { status: 400 });
    changes.role = body.role;
  }
  if (body.statut !== undefined) {
    if (typeof body.statut !== "string" || !STATUSES.includes(body.statut as Statut)) return NextResponse.json({ error: "Le statut sélectionné est invalide." }, { status: 400 });
    changes.statut = body.statut;
  }

  const { data, error } = await authorization.client
    .from("membres")
    .update(changes)
    .eq("id", params.memberId)
    .select("id, nom, email, telephone, role, statut")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.code === "23505" ? "Cette adresse e-mail est déjà utilisée." : error.message }, { status: error.code === "23505" ? 409 : 500 });
  if (!data) return NextResponse.json({ error: "Ce membre est introuvable." }, { status: 404 });
  await authorization.client.from("activity_log").insert({
    actor_id: authorization.userId,
    role_key: data.role,
    entity_id: data.id,
    action: "update",
    summary: `Mise à jour du membre ${data.nom}`,
  });
  return NextResponse.json({ member: data });
}

export async function DELETE(request: Request, { params }: { params: { memberId: string } }) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (!canManageMembers(authorization.appRole)) {
    return NextResponse.json({ error: "La suppression d’un membre est réservée aux administrateurs et aux RH." }, { status: 403 });
  }
  if (!UUID.test(params.memberId)) return NextResponse.json({ error: "Ce membre est introuvable." }, { status: 404 });

  const { data: member, error: lookupError } = await authorization.client
    .from("membres")
    .select("id, nom, role")
    .eq("id", params.memberId)
    .maybeSingle();
  if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 500 });
  if (!member) return NextResponse.json({ error: "Ce membre est introuvable." }, { status: 404 });

  const { error } = await authorization.client.from("membres").delete().eq("id", member.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await authorization.client.from("activity_log").insert({
    actor_id: authorization.userId,
    role_key: member.role,
    entity_id: member.id,
    action: "archive",
    summary: `Suppression du membre ${member.nom}`,
  });
  return NextResponse.json({ deleted: true });
}
