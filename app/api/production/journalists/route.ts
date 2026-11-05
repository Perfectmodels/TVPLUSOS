import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";

export async function GET(request: Request) {
  const authorization = await authorizeProduction(request, "writing");
  if ("response" in authorization) return authorization.response;

  const { data, error } = await authorization.client
    .from("profiles")
    .select("id, nom")
    .contains("role_metiers", ["journaliste"])
    .order("nom");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ journalists: data ?? [] });
}
