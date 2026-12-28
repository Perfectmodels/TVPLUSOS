import { NextResponse } from "next/server";
import { ROLE_KEYS, isRoleKey, normalizeRoleMetiers, type AppRole, type RoleKey } from "@/lib/types";
import { validAccountPassword, ACCOUNT_PASSWORD_HINT } from "@/lib/account-password";
import { authorizeAdmin } from "@/lib/admin-api";
import {accessFields} from "@/lib/account-role-policy";

const PAGE_SIZE = 50;

type ProfileRow = {
  matricule:string;
  id: string;
  nom: string;
  role: AppRole;
  role_metier: RoleKey | null;
  role_metiers: RoleKey[];
  created_at: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function GET(request: Request) {
  const authorization = await authorizeAdmin(request);
  if ("response" in authorization) return authorization.response;

  const { searchParams } = new URL(request.url);
  const requestedPage = Number(searchParams.get("page") ?? "1");
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  try {
    const { data, error } = await authorization.client.auth.admin.listUsers({
      page,
      perPage: PAGE_SIZE,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }

    const ids = data.users.map((user) => user.id);
    const profilesResult = ids.length
      ? await authorization.client
          .from("profiles")
          .select("id, nom, role, role_metier, role_metiers, created_at, matricule")
          .in("id", ids)
      : { data: [], error: null };

    if (profilesResult.error) {
      return NextResponse.json({ error: profilesResult.error.message }, { status: 500 });
    }

    const profiles = new Map(
      ((profilesResult.data ?? []) as ProfileRow[]).map((profile) => [profile.id, profile]),
    );
    const flags = ids.length ? await authorization.client.from("tv_account_controls").select("account_id,account_enabled,technical_admin").in("account_id",ids) : {data:[],error:null};
    if(flags.error)return NextResponse.json({error:"État des comptes indisponible."},{status:503});
    const controls=new Map((flags.data??[]).map(row=>[row.account_id,row]));
    const accounts = data.users.map((user) => {
      const profile = profiles.get(user.id);
      return {
        id: user.id, matricule:profile?.matricule,
        email: user.email ?? "",
        nom:
          profile?.nom ||
          (typeof user.user_metadata?.nom === "string" ? user.user_metadata.nom : ""),
        role: profile?.role ?? "en_attente",
        enabled:profile?.role!=="en_attente"&&!!profile,
        technicalAdmin:profile?.role==="admin"||(profile?.role==="en_attente"&&controls.get(user.id)?.technical_admin===true),
        roleMetier: profile?.role_metier ?? null,
        roleMetiers: normalizeRoleMetiers(profile?.role_metiers, profile?.role_metier),
        createdAt: profile?.created_at ?? user.created_at,
        emailConfirmedAt: user.email_confirmed_at ?? null,
      };
    });

    return NextResponse.json({
      accounts,
      page,
      hasMore: data.nextPage !== null,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? `Impossible de charger les comptes : ${error.message}`
            : "Impossible de charger les comptes.",
      },
      { status: 502 },
    );
  }
}

export async function POST(request: Request) {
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

  const direct = body.password !== undefined;
  if (direct && !validAccountPassword(body.password)) {
    return NextResponse.json({ error: ACCOUNT_PASSWORD_HINT }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const nom = typeof body.nom === "string" ? body.nom.trim() : "";
  const roleMetiers: RoleKey[] | null = body.roleMetiers === undefined
    ? body.roleMetier === null ? [] : isRoleKey(body.roleMetier) ? [body.roleMetier] : []
    : Array.isArray(body.roleMetiers) && body.roleMetiers.length <= ROLE_KEYS.length && body.roleMetiers.every(isRoleKey)
      ? Array.from(new Set(body.roleMetiers as RoleKey[]))
      : null;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Saisissez une adresse e-mail valide." }, { status: 400 });
  }
  if (!nom || nom.length > 120) {
    return NextResponse.json(
      { error: "Le nom est obligatoire et ne doit pas dépasser 120 caractères." },
      { status: 400 },
    );
  }
  if (roleMetiers === null || (
    body.roleMetier !== undefined && body.roleMetiers === undefined && body.roleMetier !== null && !isRoleKey(body.roleMetier)
  )) {
    return NextResponse.json({ error: "La liste des fonctions métier est invalide." }, { status: 400 });
  }
  const access=accessFields(body,roleMetiers);
  if(!access)return NextResponse.json({error:"État ou privilèges invalides."},{status:400});
  if (!access.technicalAdmin && !roleMetiers.length) {
    return NextResponse.json(
      { error: "Attribuez un métier à chaque compte non administrateur." },
      { status: 400 },
    );
  }

  try {
    const { data, error } = direct
      ? await authorization.client.auth.admin.createUser({
          email, password: body.password as string, email_confirm: true, user_metadata: { nom },
        })
      : await authorization.client.auth.admin.inviteUserByEmail(email, {
          data: { nom }, redirectTo: "https://tvplusaos.com/auth/callback",
        });
    if (error) {
      return NextResponse.json({ error: error.code === "email_exists" || error.code === "user_already_exists" ? "Un compte existe déjà pour cette adresse e-mail." : "Création refusée. Vérifiez les informations et les exigences de sécurité." }, { status: 400 });
    }
    if (!data.user) {
      return NextResponse.json(
        { error: "Supabase n’a pas retourné le compte créé." },
        { status: 502 },
      );
    }

    const sync=await authorization.client.rpc("tv_sync_account_v2",{uid:data.user.id,actor:authorization.userId,mail:email,full_name:nom,enabled:access.enabled,technical_admin:access.technicalAdmin,jobs:roleMetiers,must_change:direct?body.forceChange===true:false});
    const {data:profile,error:profileError}=sync.error?{data:null,error:sync.error}:await authorization.client.from("profiles").select("id,nom,role,role_metier,role_metiers,created_at,matricule").eq("id",data.user.id).single();
    if (profileError || !profile) {
      let rollbackError: string | null = null;
      try {
        const rollback = await authorization.client.auth.admin.deleteUser(data.user.id);
        rollbackError = rollback.error?.message ?? null;
      } catch (error) {
        rollbackError = error instanceof Error ? error.message : "Erreur inattendue.";
      }
      return NextResponse.json(
        {
          error: rollbackError
            ? `Le compte a été créé, mais son profil n’a pas pu être configuré (${profileError?.message}). La suppression automatique a échoué (${rollbackError}) ; supprimez manuellement l’invitation ${email}.`
            : `Création annulée : impossible de configurer le profil (${profileError?.message}).`,
        },
        { status: 500 },
      );
    }

    const audit = await authorization.client.from("activity_log").insert({
      actor_id: authorization.userId, role_key: "administration", entity_id: profile.id,
      action: "create", summary: direct ? "Création directe d’un compte utilisateur" : "Invitation d’un compte utilisateur",
    });
    return NextResponse.json(
      {
        auditWarning: !!audit.error,
        account: {
          id: profile.id, matricule:profile.matricule,
          email: data.user.email ?? email,
          nom: profile.nom,
          role: profile.role,
          enabled:access.enabled,technicalAdmin:access.technicalAdmin,
          roleMetier: profile.role_metier,
          roleMetiers: profile.role_metiers,
          createdAt: profile.created_at,
          emailConfirmedAt: data.user.email_confirmed_at ?? null,
        },
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Impossible de confirmer la création du compte. Vérifiez la liste avant de réessayer.",
      },
      { status: 502 },
    );
  }
}
