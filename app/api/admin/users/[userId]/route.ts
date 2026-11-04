import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAppRole, isRoleKey, type AppRole, type RoleKey } from "@/lib/types";
import { authorizeAdmin } from "@/lib/admin-api";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function countAdministrators(client: SupabaseClient) {
  return client.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
}

export async function PATCH(
  request: Request,
  { params }: { params: { userId: string } },
) {
  const authorization = await authorizeAdmin(request);
  if ("response" in authorization) return authorization.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }
  if (!isRecord(body)) {
    return NextResponse.json({ error: "Le contenu de la requête est invalide." }, { status: 400 });
  }

  const updates: { nom?: string; role?: AppRole; role_metier?: RoleKey | null } = {};
  if (body.nom !== undefined) {
    if (typeof body.nom !== "string" || !body.nom.trim() || body.nom.trim().length > 120) {
      return NextResponse.json(
        { error: "Le nom est obligatoire et ne doit pas dépasser 120 caractères." },
        { status: 400 },
      );
    }
    updates.nom = body.nom.trim();
  }
  if (body.role !== undefined) {
    if (!isAppRole(body.role)) {
      return NextResponse.json({ error: "Le rôle sélectionné est invalide." }, { status: 400 });
    }
    updates.role = body.role;
  }
  if (body.roleMetier !== undefined) {
    if (body.roleMetier !== null && !isRoleKey(body.roleMetier)) {
      return NextResponse.json({ error: "Le métier sélectionné est invalide." }, { status: 400 });
    }
    updates.role_metier = body.roleMetier;
  } else if (updates.role === "admin") {
    updates.role_metier = null;
  }
  if (updates.role === "admin" && updates.role_metier) {
    return NextResponse.json(
      { error: "Un compte administrateur ne peut pas être associé à un métier." },
      { status: 400 },
    );
  }
  if (!Object.keys(updates).length) {
    return NextResponse.json({ error: "Aucune modification à enregistrer." }, { status: 400 });
  }

  if (updates.role !== undefined || updates.role_metier !== undefined) {
    const { data: target, error: targetError } = await authorization.client
      .from("profiles")
      .select("role, role_metier")
      .eq("id", params.userId)
      .maybeSingle();
    if (targetError) {
      return NextResponse.json({ error: targetError.message }, { status: 500 });
    }
    if (!target) {
      return NextResponse.json({ error: "Ce compte est introuvable." }, { status: 404 });
    }
    const nextRole = updates.role ?? target.role;
    const nextRoleMetier =
      updates.role_metier !== undefined ? updates.role_metier : target.role_metier;
    if (nextRole === "admin" && nextRoleMetier) {
      return NextResponse.json(
        { error: "Un compte administrateur ne peut pas être associé à un métier." },
        { status: 400 },
      );
    }
    if (nextRole !== "admin" && nextRole !== "en_attente" && !nextRoleMetier) {
      return NextResponse.json(
        { error: "Attribuez un métier à chaque compte non administrateur." },
        { status: 400 },
      );
    }
    if (
      params.userId === authorization.userId &&
      ((updates.role !== undefined && target.role !== updates.role) ||
        (updates.role_metier !== undefined &&
          target.role_metier !== updates.role_metier))
    ) {
      return NextResponse.json(
        { error: "Vous ne pouvez pas modifier vos propres autorisations." },
        { status: 400 },
      );
    }
    if (
      target.role === "admin" &&
      updates.role !== undefined &&
      updates.role !== "admin"
    ) {
      const { count, error } = await countAdministrators(authorization.client);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          { error: "Impossible de retirer le rôle du dernier administrateur." },
          { status: 409 },
        );
      }
    }
  }

  const { data, error } = await authorization.client
    .from("profiles")
    .update({ ...updates, modified_by: authorization.userId })
    .eq("id", params.userId)
    .select("id, nom, role, role_metier, created_at")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Ce compte est introuvable." }, { status: 404 });

  return NextResponse.json({ account: data });
}

export async function DELETE(
  request: Request,
  { params }: { params: { userId: string } },
) {
  const authorization = await authorizeAdmin(request);
  if ("response" in authorization) return authorization.response;
  if (params.userId === authorization.userId) {
    return NextResponse.json(
      { error: "Vous ne pouvez pas supprimer votre propre compte administrateur." },
      { status: 400 },
    );
  }

  const { data: profile, error: profileError } = await authorization.client
    .from("profiles")
    .select("role")
    .eq("id", params.userId)
    .maybeSingle();
  if (profileError) return NextResponse.json({ error: profileError.message }, { status: 500 });
  if (!profile) return NextResponse.json({ error: "Ce compte est introuvable." }, { status: 404 });

  if (profile.role === "admin") {
    const { count, error } = await countAdministrators(authorization.client);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if ((count ?? 0) <= 1) {
      return NextResponse.json(
        { error: "Impossible de supprimer le dernier administrateur." },
        { status: 409 },
      );
    }
  }

  const { error: auditActorError } = await authorization.client
    .from("profiles")
    .update({ modified_by: authorization.userId })
    .eq("id", params.userId);
  if (auditActorError) {
    return NextResponse.json({ error: auditActorError.message }, { status: 500 });
  }

  const { error } = await authorization.client.auth.admin.deleteUser(params.userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 502 });
  return NextResponse.json({ deleted: true });
}
