import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAppRole, isRoleKey, normalizeRoleMetiers, type AppRole, type RoleKey } from "@/lib/types";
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

  const updates: { nom?: string; role?: AppRole; role_metier?: RoleKey | null; role_metiers?: RoleKey[] } = {};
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
  if (body.roleMetiers !== undefined || body.roleMetier !== undefined) {
    const roleMetiers = body.roleMetiers === undefined
      ? body.roleMetier === null ? [] : isRoleKey(body.roleMetier) ? [body.roleMetier] : null
      : Array.isArray(body.roleMetiers) && body.roleMetiers.length <= 16 && body.roleMetiers.every(isRoleKey)
        ? Array.from(new Set(body.roleMetiers as RoleKey[]))
        : null;
    if (roleMetiers === null) {
      return NextResponse.json({ error: "La liste des fonctions métier est invalide." }, { status: 400 });
    }
    updates.role_metiers = roleMetiers;
    updates.role_metier = roleMetiers[0] ?? null;
  }
  if (!Object.keys(updates).length) {
    return NextResponse.json({ error: "Aucune modification à enregistrer." }, { status: 400 });
  }

  if (updates.role !== undefined || updates.role_metiers !== undefined) {
    const { data: target, error: targetError } = await authorization.client
      .from("profiles")
      .select("role, role_metier, role_metiers")
      .eq("id", params.userId)
      .maybeSingle();
    if (targetError) {
      return NextResponse.json({ error: targetError.message }, { status: 500 });
    }
    if (!target) {
      return NextResponse.json({ error: "Ce compte est introuvable." }, { status: 404 });
    }
    const nextRole = updates.role ?? target.role;
    const nextRoleMetiers = updates.role_metiers ?? normalizeRoleMetiers(target.role_metiers, target.role_metier);
    if (nextRole !== "admin" && nextRole !== "en_attente" && !nextRoleMetiers.length) {
      return NextResponse.json(
        { error: "Attribuez au moins une fonction métier à chaque compte actif non administrateur." },
        { status: 400 },
      );
    }
    if (
      params.userId === authorization.userId &&
      ((updates.role !== undefined && target.role !== updates.role) ||
        (updates.role_metiers !== undefined &&
          JSON.stringify(normalizeRoleMetiers(target.role_metiers, target.role_metier)) !== JSON.stringify(updates.role_metiers)))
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

  const current=await authorization.client.from("profiles").select("nom,role,role_metier,role_metiers").eq("id",params.userId).single();
  if(!current.data)return NextResponse.json({error:"Profil introuvable."},{status:404});
  const result=params.userId===authorization.userId
    ?await authorization.client.from("profiles").update({nom:updates.nom??current.data.nom,modified_by:authorization.userId}).eq("id",params.userId)
    :await authorization.client.rpc("tv_sync_account",{uid:params.userId,actor:authorization.userId,mail:null,full_name:updates.nom??current.data.nom,level_key:updates.role??current.data.role,jobs:updates.role_metiers??normalizeRoleMetiers(current.data.role_metiers,current.data.role_metier),must_change:null});
  if(result.error)return NextResponse.json({error:"Synchronisation du profil impossible."},{status:409});
  const {data,error}=await authorization.client.from("profiles")
    .select("id, nom, role, role_metier, role_metiers, created_at")
    .eq("id", params.userId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Ce compte est introuvable." }, { status: 404 });

  return NextResponse.json({ account: { ...data, roleMetier: data.role_metier, roleMetiers: normalizeRoleMetiers(data.role_metiers, data.role_metier) } });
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
