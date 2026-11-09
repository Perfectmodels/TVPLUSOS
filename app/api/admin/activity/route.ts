import { NextResponse } from "next/server";
import { authorizeAdmin } from "@/lib/admin-api";

type ActivityRow = {
  id: string;
  actor_id: string | null;
  role_key: string;
  entity_id: string;
  action: "create" | "update" | "archive";
  summary: string;
  created_at: string;
};

export async function GET(request: Request) {
  const authorization = await authorizeAdmin(request);
  if ("response" in authorization) return authorization.response;

  const params = new URL(request.url).searchParams;
  const page = Number(params.get("page") ?? "1");
  const pageSize = Number(params.get("pageSize") ?? "40");
  if (!Number.isInteger(page) || page < 1 || page > 1000 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) return NextResponse.json({ error: "Pagination invalide." }, { status: 400 });

  const { data, error, count } = await authorization.client
    .from("activity_log")
    .select("id, actor_id, role_key, entity_id, action, summary, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = (data ?? []) as ActivityRow[];
  const actorIds = Array.from(
    new Set(rows.flatMap((row) => (row.actor_id ? [row.actor_id] : []))),
  );
  const profilesResult = actorIds.length
    ? await authorization.client
        .from("profiles")
        .select("id, nom")
        .in("id", actorIds)
    : { data: [], error: null };
  if (profilesResult.error) {
    return NextResponse.json({ error: profilesResult.error.message }, { status: 500 });
  }

  const namesById = new Map(
    ((profilesResult.data ?? []) as { id: string; nom: string }[]).map((profile) => [
      profile.id,
      profile.nom,
    ]),
  );
  const activity = rows.map((row) => ({
    ...row,
    actor_name: row.actor_id ? namesById.get(row.actor_id) ?? "Compte supprimé" : "Système",
  }));
  return NextResponse.json({ activity, page, pageSize, total: count ?? 0, hasMore: (count ?? 0) > page * pageSize }, { headers: { "Cache-Control": "private, no-store" } });
}
