import { NextResponse } from "next/server";
import { authorizeProduction } from "@/lib/admin-api";
import { canManageEditorial } from "@/lib/editorial";
import { CONTENT_KINDS, isWorkDate, nextStage, type NewsroomItem } from "@/lib/newsroom";
import { hasBusinessRole, normalizeRoleMetiers } from "@/lib/types";

export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
function dbError(message: string) {
  return fail(/newsroom_|schema cache/i.test(message) ? "Le module de suivi doit être initialisé dans Supabase avec le script supabase/newsroom.sql." : message, 500);
}
export async function GET(request: Request) {
  const auth = await authorizeProduction(request, "newsroom");
  if ("response" in auth) return auth.response;
  const date = new URL(request.url).searchParams.get("date");
  if (!isWorkDate(date)) return fail("Date invalide.");
  const start = `${date}T00:00:00+01:00`;
  const end = new Date(Date.parse(start) + 86400000).toISOString();
  const editorManager = canManageEditorial(auth.appRole, auth.roleMetiers);
  const webManager=!editorManager&&hasBusinessRole(auth.roleMetiers,"chef_service_web");
  const manager=editorManager||webManager;
  let query = auth.client.from("newsroom_items").select("*")
    .or(`work_date.eq.${date},and(proposed_at.gte.${start},proposed_at.lt.${end}),and(published_at.gte.${start},published_at.lt.${end})`)
    .order("proposed_at", { ascending: false }).limit(1000);
  if(webManager)query=query.eq("channel","digital");
  if (!manager) query = query.or(`assigned_to.eq.${auth.userId},proposed_by.eq.${auth.userId}`);
  const [items, profiles, conferences, conductors] = await Promise.all([
    query,
    manager ? (webManager?auth.client.from("profiles").select("id,nom,role_metier,role_metiers").neq("role","en_attente").overlaps("role_metiers",["chef_service_web","redacteur_web","community_manager"]).order("nom"):auth.client.from("profiles").select("id,nom,role_metier,role_metiers").neq("role", "en_attente").order("nom")) : auth.client.from("profiles").select("id,nom,role_metier,role_metiers").eq("id", auth.userId),
    editorManager ? auth.client.from("editorial_conferences").select("id,title").is("archived_at", null).order("starts_at", { ascending: false }).limit(100) : Promise.resolve({ data: [], error: null }),
    auth.client.from("production_conductors").select("id,name,air_date").eq("air_date", date).is("archived_at", null),
  ]);
  const error = items.error || profiles.error || conferences.error || conductors.error;
  if (error) return dbError(error.message);
  if ((items.data ?? []).length >= 1000) return fail("Plus de 1 000 sujets : le rapport nécessite un périmètre plus restreint.", 422);
  const ids = (items.data ?? []).map((item) => item.id);
  // At most eight events per subject: batches stay below PostgREST's default 1,000-row cap.
  const batches = Array.from({ length: Math.ceil(ids.length / 100) }, (_, index) => ids.slice(index * 100, index * 100 + 100));
  const eventResults = await Promise.all(batches.map((batch) => auth.client.from("newsroom_stage_events").select("*").in("item_id", batch).order("occurred_at").limit(800)));
  const eventError = eventResults.find((result) => result.error)?.error;
  if (eventError) return dbError(eventError.message);
  return NextResponse.json({ items: items.data, profiles: profiles.data, conferences: conferences.data, conductors: conductors.data, events: eventResults.flatMap((result) => result.data ?? []), manager, webManager, userId: auth.userId });
}

export async function POST(request: Request) {
  const auth = await authorizeProduction(request, "newsroom");
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Requête invalide."); }
  if (!record(body) || Object.keys(body).some((key) => !["title", "kind", "channel", "workDate"].includes(key)) ||
    typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 200 ||
    !CONTENT_KINDS.some((kind) => kind.value === body.kind) || !["antenne", "digital"].includes(String(body.channel)) ||
    !isWorkDate(body.workDate) ||
    (body.kind === "cabine" && body.channel !== "antenne")) return fail("Les informations du sujet sont invalides.");
  if(auth.appRole!=="admin"&&!canManageEditorial(auth.appRole,auth.roleMetiers)&&auth.roleMetiers.every(r=>["chef_service_web","redacteur_web","community_manager"].includes(r))&&body.channel!=="digital")return fail("Le service Web propose uniquement des contenus numériques.",403);
  const { data, error } = await auth.client.from("newsroom_items").insert({ title: body.title.trim(), kind: body.kind,
    channel: body.channel, work_date: body.workDate, proposed_by: auth.userId, updated_by: auth.userId }).select("id").single();
  if (error) return dbError(error.message);
  return NextResponse.json({ item: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await authorizeProduction(request, "newsroom");
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Requête invalide."); }
  if (!record(body) || Object.keys(body).some((key) => !["id", "version", "action", "assignedTo", "conferenceId", "conductorId", "publishedUrl"].includes(key)) || typeof body.id !== "string" || !uuid.test(body.id) || !Number.isInteger(body.version) || !["assign", "advance", "link"].includes(String(body.action))) return fail("Modification invalide.");
  const { data, error } = await auth.client.from("newsroom_items").select("*").eq("id", body.id).maybeSingle();
  if (error) return dbError(error.message);
  const item = data as NewsroomItem | null;
  if (!item) return fail("Sujet introuvable.", 404);
  const editorManager = canManageEditorial(auth.appRole, auth.roleMetiers);
  const webManager=!editorManager&&hasBusinessRole(auth.roleMetiers,"chef_service_web");
  const manager=editorManager||webManager;
  if(webManager&&item.channel!=="digital")return fail("Le chef Web supervise uniquement les contenus numériques.",403);
  if (!manager && item.assigned_to !== auth.userId) return fail("Cette action est réservée au responsable affecté ou au chef d’édition.", 403);
  const update: Record<string, unknown> = { updated_by: auth.userId };
  if (body.action === "assign") {
    if (!manager || item.stage !== "propose") return fail("Seule la direction éditoriale peut affecter une proposition.", 403);
    if (typeof body.assignedTo !== "string" || !uuid.test(body.assignedTo)) return fail("Choisissez un responsable.");
    const profile = await auth.client.from("profiles").select("id,role,role_metier,role_metiers").eq("id", body.assignedTo).neq("role", "en_attente").maybeSingle();
    if (profile.error) return dbError(profile.error.message);
    if (!profile.data) return fail("Compte actif introuvable.");
    const roles = normalizeRoleMetiers(profile.data.role_metiers, profile.data.role_metier);
    if (item.kind === "cabine" && !hasBusinessRole(roles, "presentateur")) return fail("Un sujet cabine doit être affecté à un présentateur.");
    if (item.channel === "antenne" && item.kind !== "cabine" && !hasBusinessRole(roles, "journaliste") && !hasBusinessRole(roles, "correspondant")) return fail("Un sujet antenne doit être affecté à un journaliste ou correspondant.");
    if (item.channel === "digital" && !["journaliste", "community_manager", "correspondant","redacteur_web","chef_service_web"].some((role) => roles.includes(role as typeof roles[number]))) return fail("Choisissez un journaliste, correspondant ou community manager pour le digital.");
    if(webManager&&!roles.some(r=>["redacteur_web","community_manager","chef_service_web"].includes(r)))return fail("Affectez un collaborateur du service Web.",403);
    update.assigned_to = body.assignedTo;
    update.stage = "affecte";
    for (const [key, table, column] of [["conferenceId", "editorial_conferences", "conference_id"], ["conductorId", "production_conductors", "conductor_id"]]) {
      if (body[key]) {
        if(webManager)return fail("Le Web ne peut pas modifier les associations antenne ni conférence.",403);
        if (typeof body[key] !== "string" || !uuid.test(body[key])) return fail("Association invalide.");
        const linked = await auth.client.from(table).select("id").eq("id", body[key]).is("archived_at", null).maybeSingle();
        if (linked.error) return dbError(linked.error.message);
        if (!linked.data) return fail("Conférence ou émission introuvable.");
        update[column] = body[key];
      }
    }
  } else if (body.action === "advance") {
    const next = nextStage(item);
    if (!next || next === "affecte") return fail("Ce sujet doit être affecté avant de démarrer.");
    if (next === "publie" && !manager) return fail("Le chef d’édition confirme la publication ou la présentation définitive.", 403);
    update.stage = next;
  } else {
    if (typeof body.publishedUrl !== "string" || body.publishedUrl.length > 2000) return fail("Lien invalide.");
    if (body.publishedUrl) {
      try { if (!["https:", "http:"].includes(new URL(body.publishedUrl).protocol)) return fail("Le lien doit utiliser HTTP ou HTTPS."); } catch { return fail("Lien invalide."); }
    }
    update.published_url = body.publishedUrl;
  }
  const saved = await auth.client.from("newsroom_items").update(update).eq("id", item.id).eq("version", body.version).select("id").maybeSingle();
  if (saved.error) return dbError(saved.error.message);
  if (!saved.data) return fail("Le sujet a été modifié entre-temps. Actualisez avant de réessayer.", 409);
  return NextResponse.json({ item: saved.data });
}
