import { NextResponse } from "next/server";
import { authorizeUser } from "@/lib/admin-api";

/**
 * A single authenticated, server-side snapshot for cross-department dashboards.
 * All counts are sourced from the same database; no client-side service key.
 */
export async function GET(request: Request) {
  const auth = await authorizeUser(request);
  if ("response" in auth) return auth.response;
  if (auth.appRole === "en_attente") {
    return NextResponse.json({ error: "Compte en attente de validation." }, { status: 403 });
  }

  const canSeeOrganization = auth.appRole === "admin" ||
    auth.roleMetiers.some((role) => [
      "directeur_information", "president_directeur_general", "redacteur_en_chef", "chef_edition",
    ].includes(role));

  const sources = [
    { key: "veille", table: "editorial_watch_items" },
    { key: "sujets", table: "production_subjects" },
    { key: "conducteurs", table: "production_conductors" },
    { key: "contenus", table: "cms_contents" },
    { key: "publications", table: "editorial_publications" },
    { key: "missions", table: "editorial_missions" },
    { key: "taches", table: "editorial_tasks" },
  ] as const;

  const modules={veille:["editorial"],sujets:["timeline","writing"],conducteurs:["writing","presenter"],contenus:["cms"],publications:["digital"],missions:["tasks"],taches:["tasks"]} as const;
  const results = await Promise.all(sources.map(async ({ key, table }) => {
    if(auth.appRole!=="admin"&&modules[key].some(m=>auth.deniedModules?.includes(m)))return [key,null,null] as const;
    let query = auth.client.from(table).select("id", { count: "exact", head: true }).is("archived_at", null);
    // Non-management staff only receive counts for their own assigned work
    // where the schema supports an assignment column.
    if (!canSeeOrganization) {
      if (table === "editorial_missions" || table === "editorial_tasks" ||
          table === "editorial_watch_items") query = query.eq("assigned_to", auth.userId);
      else if (table === "production_subjects") query = query.eq("jri_id", auth.userId);
      else if (table === "cms_contents") query = query.eq("author_id", auth.userId);
      else if (table === "editorial_publications") query = query.eq("created_by", auth.userId);
      else return [key, null, null] as const;
    }
    const { count, error } = await query;
    return [key, count, error?.message ?? null] as const;
  }));

  const errors = results.filter(([, , error]) => error).map(([module, , error]) => ({ module, error }));
  if (errors.length && !results.some(([, count, error]) => count !== null && !error)) {
    return NextResponse.json({ error: "Certains indicateurs sont indisponibles.", details: errors }, { status: 503 });
  }

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    scope: canSeeOrganization ? "organisation" : "personnel",
    indicators: Object.fromEntries(results.map(([key, count]) => [key, count])),
    warnings: errors.map(({ module }) => module),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
