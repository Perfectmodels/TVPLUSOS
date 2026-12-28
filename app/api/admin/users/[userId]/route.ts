import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ROLE_KEYS, isAppRole, isRoleKey, normalizeRoleMetiers, type AppRole, type RoleKey } from "@/lib/types";
import { authorizeAdmin } from "@/lib/admin-api";
import {accessFields} from "@/lib/account-role-policy";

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
      : Array.isArray(body.roleMetiers) && body.roleMetiers.length <= ROLE_KEYS.length && body.roleMetiers.every(isRoleKey)
        ? Array.from(new Set(body.roleMetiers as RoleKey[]))
        : null;
    if (roleMetiers === null) {
      return NextResponse.json({ error: "La liste des fonctions métier est invalide." }, { status: 400 });
    }
    updates.role_metiers = roleMetiers;
    updates.role_metier = roleMetiers[0] ?? null;
  }
  const current=await authorization.client.from("profiles").select("nom,role,role_metier,role_metiers").eq("id",params.userId).maybeSingle();
  if(current.error)return NextResponse.json({error:"Profil indisponible."},{status:503});
  if(!current.data)return NextResponse.json({error:"Profil introuvable."},{status:404});
  const target=current.data;
  const jobList=normalizeRoleMetiers(target.role_metiers,target.role_metier);
  const roles=updates.role_metiers??jobList;
  const controls=await authorization.client.from("tv_account_controls").select("technical_admin").eq("account_id",params.userId).maybeSingle();
  if(controls.error)return NextResponse.json({error:"État du compte indisponible."},{status:503});
  const fallback={enabled:target.role!=="en_attente",technicalAdmin:target.role==="admin"||(target.role==="en_attente"&&controls.data?.technical_admin===true)};
  const access=accessFields(body,roles,fallback);
  if(!access)return NextResponse.json({error:"État ou privilèges invalides."},{status:400});
  if(!access.technicalAdmin&&!roles.length)return NextResponse.json({error:"Attribuez une fonction métier."},{status:400});
  const changesAccess=access.enabled!==fallback.enabled||access.technicalAdmin!==fallback.technicalAdmin||JSON.stringify(roles)!==JSON.stringify(jobList);
  if(params.userId===authorization.userId&&changesAccess)return NextResponse.json({error:"Vous ne pouvez pas modifier vos propres autorisations."},{status:400});
  if(target.role==="admin"&&access.role!=="admin"){
    const {count,error}=await countAdministrators(authorization.client);
    if(error)return NextResponse.json({error:"Vérification des administrateurs impossible."},{status:503});
    if((count??0)<=1)return NextResponse.json({error:"Impossible de retirer le dernier administrateur actif."},{status:409});
  }
  const result=params.userId===authorization.userId
    ?await authorization.client.from("profiles").update({nom:updates.nom??target.nom,modified_by:authorization.userId}).eq("id",params.userId)
    :await authorization.client.rpc("tv_sync_account_v2",{uid:params.userId,actor:authorization.userId,mail:null,full_name:updates.nom??target.nom,enabled:access.enabled,technical_admin:access.technicalAdmin,jobs:roles,must_change:null});
  if(result.error)return NextResponse.json({error:"Synchronisation du profil impossible."},{status:409});
  const {data,error}=await authorization.client.from("profiles")
    .select("id, nom, role, role_metier, role_metiers, created_at")
    .eq("id", params.userId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Ce compte est introuvable." }, { status: 404 });

  return NextResponse.json({ account: { ...data, enabled:access.enabled,technicalAdmin:access.technicalAdmin,roleMetier: data.role_metier, roleMetiers: normalizeRoleMetiers(data.role_metiers, data.role_metier) } });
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
