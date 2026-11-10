import { NextResponse } from "next/server";
import { authorizeUser } from "@/lib/admin-api";
import { canAccessProductionModule } from "@/lib/production";

export async function GET(request: Request) {
  const authorization = await authorizeUser(request);
  if ("response" in authorization) return authorization.response;
  if (!canAccessProductionModule(authorization.appRole, authorization.roleMetiers, "cms")) {
    return NextResponse.json({ error: "Accès CMS non autorisé." }, { status: 403 });
  }
  const { data, error } = await authorization.client
    .from("cms_categories")
    .select("id, key, label, description, parent_id")
    .order("label");
  if (error) return NextResponse.json({ error: "Impossible de charger les catégories." }, { status: 500 });
  return NextResponse.json({ categories: data ?? [] });
}
