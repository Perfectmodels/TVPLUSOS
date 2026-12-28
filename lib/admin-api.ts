import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {canSuperviseTasks,isPersonalWorkspace} from "@/lib/role-catalog";
import { hasBusinessRole, isAppRole, isRoleKey, normalizeRoleMetiers, type AppRole, type RoleKey } from "@/lib/types";
import {
  normalizeDeniedModules,
  canAccessGuestStation,
  canAccessProductionModule,
  type GuestStation,
  type ProductionModule,
} from "@/lib/production";

export type AdminContext = {
  presentedIds?: string[];
  changeRequired?: boolean;
  client: SupabaseClient;
  userId: string;
  appRole: AppRole;
  roleMetier: RoleKey | null;
  roleMetiers: RoleKey[];
  deniedModules: ProductionModule[];
};

export type Authorization = AdminContext | { response: NextResponse };

export async function authorizeUser(request: Request, allowChange=false): Promise<Authorization> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !publishableKey || !serviceRoleKey) {
    return {
      response: NextResponse.json(
        { error: "La configuration serveur de Supabase est incomplète." },
        { status: 503 },
      ),
    };
  }

  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    return {
      response: NextResponse.json({ error: "Authentification requise." }, { status: 401 }),
    };
  }

  const userClient = createClient(url, publishableKey, {
    global: {
      headers: { Authorization: `Bearer ${token}` },
    },
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });

  try {
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData.user) {
      return {
        response: NextResponse.json({ error: "Session invalide ou expirée." }, { status: 401 }),
      };
    }

    const { data: profile, error: profileError } = await userClient
      .from("profiles")
      .select("role, role_metier, role_metiers")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (profileError) {
      return {
        response: NextResponse.json(
          { error: `Vérification des droits impossible : ${profileError.message}` },
          { status: 500 },
        ),
      };
    }
    if (!profile || !isAppRole(profile.role)) {
      return {
        response: NextResponse.json(
          { error: "Le profil d’accès de ce compte est introuvable." },
          { status: 403 },
        ),
      };
    }

    const client = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });

    const {session_id:sid}=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString());
    const check=await client.rpc("tv_access_state",{uid:userData.user.id,sid});
    if(check.error||!check.data)return {response:NextResponse.json({error:"Contrôle de session indisponible."},{status:503})};
    if(!check.data.allowed||profile.role==="en_attente")return {response:NextResponse.json({error:"Session révoquée."},{status:401})};
    if(check.data.change&&!allowChange)return {response:NextResponse.json({error:"Changement du mot de passe obligatoire."},{status:403})};
    const roleMetiers = normalizeRoleMetiers(profile.role_metiers, profile.role_metier);
    const access=profile.role==="admin"?{data:null,error:null}:await client.from("account_module_restrictions").select("denied_modules").eq("account_id",userData.user.id).maybeSingle();
    if(access.error)return {response:NextResponse.json({error:"Vérification des restrictions impossible."},{status:503})};
    const deniedModules=normalizeDeniedModules(access.data?.denied_modules);
    return {
      client,
      presentedIds:profile.role!=="admin" && roleMetiers.includes("presentateur") && !roleMetiers.some(r=>["directeur_information","redacteur_en_chef","chef_edition","president_directeur_general","realisateur"].includes(r)) ? (check.data.presented??[]) : undefined,
      changeRequired:check.data.change,
      deniedModules,
      userId: userData.user.id,
      appRole: profile.role,
      roleMetier: isRoleKey(profile.role_metier) ? profile.role_metier : roleMetiers[0] ?? null,
      roleMetiers,
    };
  } catch (error) {
    return {
      response: NextResponse.json(
        {
          error:
            error instanceof Error
              ? `Impossible de vérifier les droits : ${error.message}`
              : "Impossible de vérifier les droits.",
        },
        { status: 502 },
      ),
    };
  }
}

export async function authorizeAdmin(request: Request): Promise<Authorization> {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization;
  if (authorization.appRole !== "admin") {
    return {
      response: NextResponse.json(
        { error: "Cette action est réservée aux administrateurs." },
        { status: 403 },
      ),
    };
  }
  return authorization;
}

export async function authorizeWorkspace(
  request: Request,
  roleKey: RoleKey,
): Promise<Authorization> {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization;
  if (authorization.appRole === "en_attente" || (authorization.appRole !== "admin" && !hasBusinessRole(authorization.roleMetiers, roleKey))) {
    return {
      response: NextResponse.json(
        { error: "Vous n’avez pas accès à cet espace métier." },
        { status: 403 },
      ),
    };
  }
  return authorization;
}

export async function authorizeProduction(
  request: Request,
  module: ProductionModule | readonly ProductionModule[],
  related: readonly ProductionModule[] = [],
): Promise<Authorization> {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization;
  const modules = typeof module === "string" ? [module] : module;
  if (
    (authorization.appRole!=="admin"&&[...modules,...related].some(candidate=>authorization.deniedModules.includes(candidate))) ||
    !modules.some((candidate) =>
      canAccessProductionModule(authorization.appRole, authorization.roleMetiers, candidate,authorization.deniedModules),
    )
  ) {
    return {
      response: NextResponse.json(
        { error: "Vous n’avez pas accès à ce module de production." },
        { status: 403 },
      ),
    };
  }
  return authorization;
}

export async function authorizeGuestStation(
  request: Request,
  station: GuestStation,
): Promise<Authorization> {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization;
  if (!canAccessGuestStation(authorization.appRole, authorization.roleMetiers, station,authorization.deniedModules)) {
    return {
      response: NextResponse.json(
        { error: "Vous n’avez pas accès à ce poste de contrôle." },
        { status: 403 },
      ),
    };
  }
  return authorization;
}

/** Only the task register can be supervised cross-role. Never grants access to the other dashboard or operational APIs. */
export async function authorizeWorkspaceItems(request:Request,roleKey:RoleKey):Promise<Authorization>{
 const a=await authorizeUser(request);if("response" in a)return a;
 if(a.appRole!=="admin"&&a.deniedModules.includes("tasks"))return {response:NextResponse.json({error:"Accès aux tâches bloqué."},{status:403})};
 if(a.appRole!=="admin"&&!a.roleMetiers.includes(roleKey)&&!canSuperviseTasks(a.roleMetiers,roleKey))return {response:NextResponse.json({error:"Accès à ces tâches refusé."},{status:403})};
 return a;
}
export function isPersonalTaskAccess(a:AdminContext,roleKey:RoleKey){return a.appRole!=="admin"&&isPersonalWorkspace(roleKey)&&!canSuperviseTasks(a.roleMetiers,roleKey);}
