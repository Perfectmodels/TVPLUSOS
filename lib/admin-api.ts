import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { hasBusinessRole, isAppRole, isRoleKey, normalizeRoleMetiers, type AppRole, type RoleKey } from "@/lib/types";
import {
  normalizeDeniedModules,
  canAccessGuestStation,
  canAccessProductionModule,
  type GuestStation,
  type ProductionModule,
} from "@/lib/production";

export type AdminContext = {
  client: SupabaseClient;
  userId: string;
  appRole: AppRole;
  roleMetier: RoleKey | null;
  roleMetiers: RoleKey[];
  deniedModules: ProductionModule[];
};

export type Authorization = AdminContext | { response: NextResponse };

export async function authorizeUser(request: Request): Promise<Authorization> {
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

    const roleMetiers = normalizeRoleMetiers(profile.role_metiers, profile.role_metier);
    const access=profile.role==="admin"||profile.role==="en_attente"?{data:null,error:null}:await client.from("account_module_restrictions").select("denied_modules").eq("account_id",userData.user.id).maybeSingle();
    if(access.error)return {response:NextResponse.json({error:"Vérification des restrictions impossible."},{status:503})};
    const deniedModules=normalizeDeniedModules(access.data?.denied_modules);
    return {
      client,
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
