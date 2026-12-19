import {guestPassKey} from "@/lib/guest-pass-key";
import { NextResponse } from "next/server";
import { authorizeAdmin } from "@/lib/admin-api";
import { SUBJECT_WORKFLOW } from "@/lib/production";
import { isWorkDate, workDay } from "@/lib/newsroom";
import { CONTROL_GROUP_KEYS, type ControlFilter, type ControlGroup } from "@/lib/admin-control";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const auth = await authorizeAdmin(request);
  if ("response" in auth) return auth.response;
  const params = new URL(request.url).searchParams;
  const view = params.get("view") ?? "overview";
  const date = params.get("date") ?? workDay();
  const page = Number(params.get("page") ?? "1");
  const groupKey = params.get("group");
  const filter = params.get("filter");
  const sort = params.get("sort") ?? "date";
  if ((filter && !["sujets", "emissions", "validations", "collaborateurs", "retards", "incidents"].includes(filter)) || !["date", "title"].includes(sort)) return NextResponse.json({ error: "Filtre invalide." }, { status: 400, headers });
  const search = (params.get("q") ?? "").replace(/[^a-zA-Z0-9\u00C0-\u024F\s-]/g, " ").trim().slice(0, 100);
  if (!["overview", "records", "search", "system"].includes(view) || !isWorkDate(date) || !Number.isInteger(page) || page < 1 || page > 1000 ||
    (groupKey && !CONTROL_GROUP_KEYS.some((key) => key === groupKey))) return NextResponse.json({ error: "Le périmètre demandé est invalide." }, { status: 400, headers });

  if (view === "system") {
    const [database, storage, watch] = await Promise.all([
      auth.client.from("profiles").select("id", { head: true, count: "exact" }),
      auth.client.storage.listBuckets(),
      auth.client.from("editorial_watch_items").select("detected_at").order("detected_at", { ascending: false }).limit(1),
    ]);
    return NextResponse.json({ generatedAt: new Date().toISOString(), services: [
      { key: "database", name: "Base de données", status: database.error ? "attention" : "ok", detail: database.error ? "La lecture de contrôle a échoué." : "Lecture authentifiée du référentiel utilisateurs réussie." },
      { key: "storage", name: "Stockage multimédia", status: storage.error ? "attention" : "ok", detail: storage.error ? "L’inventaire du stockage est indisponible." : `${storage.data?.length ?? 0} espace(s) de stockage accessible(s). Les transferts et le transcodage ne sont pas testés par ce contrôle.` },
      { key: "watch", name: "Collecte de veille", status: watch.error ? "attention" : "non_verifie", detail: watch.error ? "La dernière réception ne peut pas être consultée." : watch.data?.[0]?.detected_at ? `Dernier élément reçu : ${watch.data[0].detected_at}. L’exécution du planificateur n’est pas instrumentée ici.` : "Aucun élément reçu. Le planificateur doit être vérifié séparément." },
      { key: "ai", name: "Service IA éditorial", status: "non_verifie", detail: process.env.GROQ_API_KEY ? "Configuration serveur présente. Disponibilité du fournisseur non testée." : "Aucune clé fournisseur configurée dans cet environnement." },
      { key: "external", name: "Plateformes sociales", status: "non_verifie", detail: "La publication reste consignée manuellement. Aucun état de santé de connecteur externe n’est disponible." },
      { key: "backups", name: "Sauvegardes et restauration", status: "non_verifie", detail: "Les sauvegardes et les essais de restauration doivent être contrôlés depuis l’hébergement de la base." },
    ], configuration: {
      timeZone: "Africa/Lagos", siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? null,
      serverDatabaseConfigured: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      guestQrConfigured: await guestPassKey(auth.client).then(()=>true,()=>false),
      permissions: "Fonctions cumulables ; politiques d’accès définies dans les API.",
    } }, { headers });
  }

  const limit = view === "overview" ? 6 : 20;
  const offset = view === "overview" ? 0 : (page - 1) * limit;
  const now = new Date().toISOString();
  type Source = { key: string; label: string; filter: ControlFilter; table: string; title: string; status: string; date: string; href: string; archived?: boolean };
  const sources: Source[] = [
    { key: "production", label: "Sujets des conducteurs", filter: "sujets", table: "production_subjects", title: "title", status: "workflow_state", date: "created_at", href: "/production/edition", archived: true },
    { key: "redaction", label: "Sujets du suivi rédactionnel", filter: "sujets", table: "newsroom_items", title: "title", status: "stage", date: "proposed_at", href: "/redaction/suivi" },
    { key: "emissions", label: "Émissions et conducteurs à venir", filter: "emissions", table: "production_conductors", title: "name", status: "air_date", date: "air_date", href: "/production/conducteurs", archived: true },
    { key: "validation_production", label: "Productions à valider", filter: "validations", table: "production_subjects", title: "title", status: "workflow_state", date: "updated_at", href: "/production/edition", archived: true },
    { key: "validation_cms", label: "Articles à valider", filter: "validations", table: "cms_contents", title: "title", status: "status", date: "updated_at", href: "/cms", archived: true },
    { key: "validation_digital", label: "Publications à valider", filter: "validations", table: "editorial_publications", title: "title", status: "status", date: "updated_at", href: "/numerique", archived: true },
    { key: "acces", label: "Comptes en attente", filter: "collaborateurs", table: "profiles", title: "nom", status: "role", date: "created_at", href: "/admin" },
    { key: "retard_missions", label: "Missions hors délai", filter: "retards", table: "editorial_missions", title: "title", status: "status", date: "due_at", href: "/redaction?tab=missions", archived: true },
    { key: "retard_taches", label: "Tâches éditoriales hors délai", filter: "retards", table: "editorial_tasks", title: "title", status: "status", date: "due_at", href: "/redaction?tab=missions", archived: true },
    { key: "retard_metiers", label: "Tâches métier hors délai", filter: "retards", table: "workspace_items", title: "title", status: "status", date: "due_at", href: "/redaction", archived: true },
    { key: "incidents", label: "Alertes opérationnelles actives", filter: "incidents", table: "production_alerts", title: "title", status: "severity", date: "created_at", href: "/production/supervision" },
  ];
  const searchSources: Source[] = [
    { key: "recherche_comptes", label: "Collaborateurs", filter: "collaborateurs", table: "membres", title: "nom", status: "role", date: "created_at", href: "/collaborateurs" },
    { key: "recherche_cms", label: "Contenus CMS", filter: "validations", table: "cms_contents", title: "title", status: "status", date: "updated_at", href: "/cms", archived: true },
    { key: "recherche_emissions", label: "Émissions", filter: "emissions", table: "production_conductors", title: "name", status: "air_date", date: "air_date", href: "/production/conducteurs", archived: true },
    { key: "recherche_sujets", label: "Sujets de production", filter: "sujets", table: "production_subjects", title: "title", status: "workflow_state", date: "updated_at", href: "/production/edition", archived: true },
  ];
  const selected = (view === "search" ? searchSources : sources).filter((source) => (!groupKey || source.key === groupKey) && (!filter || source.filter === filter) && (params.get("actionsOnly") !== "true" || !["sujets", "emissions"].includes(source.filter)));
  if ((groupKey && !selected.length) || (view === "search" && !search)) return NextResponse.json({ groups: [], page, pageSize: limit, generatedAt: now, date }, { headers });
  const groups: ControlGroup[] = await Promise.all(selected.map(async (source) => {
    let query = auth.client.from(source.table).select(Array.from(new Set(["id", source.title, source.status, source.date, ...(source.key === "retard_metiers" ? ["role_key"] : [])])).join(","), { count: "exact" });
    if (source.archived) query = query.is("archived_at", null);
    if (view==="records" && params.get("actionsOnly")==="true" && search) query=query.ilike(source.title, `%${search}%`);
    if (view === "search") query = query.ilike(source.title, `%${search}%`);
    else switch (source.key) {
      case "production": query = query.neq("workflow_state", "diffuse"); break;
      case "redaction": query = query.neq("stage", "publie"); break;
      case "emissions": query = query.eq("air_date", date); break;
      case "validation_production": query = query.eq("workflow_state", "validation"); break;
      case "validation_cms": case "validation_digital": query = query.eq("status", "a_valider"); break;
      case "acces": query = query.eq("role", "en_attente"); break;
      case "retard_missions": query = query.lt("due_at", now).not("status", "in", "(livree,validee,annulee,cloturee)"); break;
      case "retard_taches": query = query.lt("due_at", now).neq("status", "terminee"); break;
      case "retard_metiers": query = query.lt("due_at", now).neq("status", "termine"); break;
      case "incidents": query = query.eq("status", "active"); break;
    }
    const result = await query.order(sort === "title" ? source.title : source.date, { ascending: sort === "title" || source.filter === "retards" || source.filter === "emissions" }).range(offset, offset + limit - 1);
    return { key: source.key, label: source.label, filter: source.filter, total: result.error ? null : result.count ?? 0,
      error: result.error ? "Cette source ne peut pas être chargée pour le moment." : undefined,
      items: (result.data ?? []).map((entry: unknown) => {
        const row = entry as Record<string, string | null>;
        return { id: row.id!, title: row[source.title] || "Sans titre", status: row[source.status] || "", date: row[source.date], href: source.key === "retard_metiers" && row.role_key && /^[a-z_]+$/.test(row.role_key) ? `/roles/${row.role_key}` : source.href };
      }),
    };
  }));
  if (view !== "overview") return NextResponse.json({ groups, page, pageSize: limit, generatedAt: now, date }, { headers });
  const [members, accounts, editions, sequences, messages, pipeline] = await Promise.all([
    auth.client.from("membres").select("id", { count: "exact", head: true }),
    auth.client.from("profiles").select("id", { count: "exact", head: true }),
    auth.client.from("production_conductors").select("id",{count:"exact",head:true}).is("archived_at",null),
    auth.client.from("production_subjects").select("id",{count:"exact",head:true}).is("archived_at",null),
    auth.client.from("production_public_messages").select("id",{count:"exact",head:true}),
    Promise.all(SUBJECT_WORKFLOW.map(async (stage) => {
      const { count, error } = await auth.client.from("production_subjects").select("id", { count: "exact", head: true }).eq("workflow_state", stage.value).is("archived_at", null);
      return { label: stage.label, value: error ? null : count ?? 0 };
    })),
  ]);
  return NextResponse.json({ generatedAt: now, date, groups, collaborators: members.error ? null : members.count, inventory: { accounts: accounts.error ? null : accounts.count, editions: editions.error ? null : editions.count, sequences: sequences.error ? null : sequences.count, messages: messages.error ? null : messages.count }, pipeline }, { headers });
}
