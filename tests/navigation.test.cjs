const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const root = path.join(__dirname, "..");
function load(file, overrides = {}, env = process.env) {
  if (!fs.existsSync(path.join(root, file)) && fs.existsSync(path.join(root, file + "x"))) file += "x";
  const module = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  new Function("require", "module", "exports", "process", source)((name) => {
    if (name in overrides) return overrides[name];
    if (name.startsWith("@/")) return load(name.slice(2) + ".ts", overrides, env);
    if (name.startsWith("./")) return load(path.join(path.dirname(file), name) + ".ts", overrides, env);
    return require(name);
  }, module, module.exports, { env });
  return module.exports;
}

function authorization(role, roles = []) {
  const client = { auth: { getUser: async () => ({ data: { user: { id: "test-user" } }, error: null }) },
    from: () => ({ select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: { role, role_metiers: roles }, error: null }) }) };
  return load("lib/admin-api.ts", { "@supabase/supabase-js": { createClient: () => client } }, {
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-key", SUPABASE_SERVICE_ROLE_KEY: "test-server-key",
  });
}
const request = () => new Request("https://example.test/api", { headers: { authorization: "Bearer test-token" } });

test("Un administrateur sans fonction métier accède aux API CRUD des espaces", async () => {
  const result = await authorization("admin").authorizeWorkspace(request(), "journaliste");
  assert.equal(result.appRole, "admin"); assert.equal("response" in result, false);
});
test("Un profil sans fonction correspondante et un compte en attente restent refusés", async () => {
  for (const [role, roles] of [["rh", ["presentateur"]], ["en_attente", ["journaliste"]]]) {
    const result = await authorization(role, roles).authorizeWorkspace(request(), "journaliste");
    assert.equal(result.response.status, 403);
  }
});
test("Un collaborateur affecté à la fonction conserve son accès", async () => {
  assert.equal("response" in await authorization("rh", ["journaliste"]).authorizeWorkspace(request(), "journaliste"), false);
});

function metrics(errors = [], role = "admin", roles = []) {
  const filters = [];
  const client = { from(table) {
    const result = { count: errors.includes(table) ? null : 5, error: errors.includes(table) ? { message: "Source indisponible" } : null };
    return { select() { return this; }, is() { return this; }, eq(column, value) { filters.push({ table, column, value }); return this; }, then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); } };
  } };
  return { filters, route: load("app/api/dashboard/central/route.ts", { "@/lib/admin-api": { authorizeUser: async () => ({ appRole: role, roleMetiers: roles, userId: "self", client }) } }) };
}
test("Une source en panne ne supprime pas les autres métriques", async () => {
  const { route } = metrics(["cms_contents"]);
  const response = await route.GET(request()); const body = await response.json();
  assert.equal(response.status, 200); assert.equal(body.indicators.veille, 5); assert.equal(body.indicators.contenus, null); assert.deepEqual(body.warnings, ["contenus"]);
});
test("Une panne totale reste une erreur visible, sans faux compteurs à zéro", async () => {
  const { route } = metrics(["editorial_watch_items", "production_subjects", "production_conductors", "cms_contents", "editorial_publications", "editorial_missions", "editorial_tasks"]);
  assert.equal((await route.GET(request())).status, 503);
});
test("Les métriques personnelles restent limitées à l'utilisateur", async () => {
  const { route, filters } = metrics([], "rh", ["journaliste"]);
  const body = await (await route.GET(request())).json();
  assert.equal(body.scope, "personnel"); assert.equal(body.indicators.conducteurs, null);
  assert.ok(filters.some((entry) => entry.table === "cms_contents" && entry.column === "author_id" && entry.value === "self"));
  assert.ok(filters.some((entry) => entry.table === "production_subjects" && entry.column === "jri_id" && entry.value === "self"));
});

function storeFixture() {
  let resolveUser; let authCalls = 0;
  const authPromise = new Promise((resolve) => { resolveUser = resolve; });
  const client = { auth: { getUser() { authCalls++; return authPromise; } }, from(table) {
    return { select() { return this; }, eq() { return this; }, single: async () => ({ data: { nom: "Test", role: "admin", role_metiers: [] }, error: null }),
      order: async () => ({ data: [], error: null }), then(resolve, reject) { return Promise.resolve({ data: [], error: null }).then(resolve, reject); } };
  } };
  const { useTeamStore } = load("lib/store.ts", { "./supabase": { supabase: client }, "@/lib/api-client": { authenticatedRequest() { throw Error("No mutation in this test"); } } });
  return { store: useTeamStore, resolveUser, calls: () => authCalls };
}
test("Les chargements simultanés partagent une seule requête d'identité", async () => {
  const f = storeFixture();
  assert.deepEqual(f.store.getState().members, []);
  const first = f.store.getState().load(); const second = f.store.getState().load();
  assert.equal(first, second); assert.equal(f.calls(), 1);
  f.resolveUser({ data: { user: { id: "self" } }, error: null }); await first;
  assert.equal(f.store.getState().appRole, "admin"); assert.equal(f.store.getState().loaded, true);
});
test("Une réponse ancienne ne restaure pas un profil après déconnexion", async () => {
  const f = storeFixture(); const loading = f.store.getState().load();
  f.store.getState().reset(); f.resolveUser({ data: { user: { id: "old-user" } }, error: null }); await loading;
  assert.equal(f.store.getState().userId, null); assert.equal(f.store.getState().appRole, null);
});
test("Les opérations qui ne répondent pas expirent explicitement", async () => {
  const { withTimeout } = load("lib/async-timeout.ts");
  await assert.rejects(withTimeout(new Promise(() => {}), 5, "Session indisponible"), /Session indisponible/);
  assert.equal(await withTimeout(Promise.resolve("ok"), 100, "Timeout"), "ok");
});

test("Le menu expose des pages réelles, y compris le suivi et le répertoire", () => {
  const React = require("react"); const { renderToStaticMarkup } = require("react-dom/server");
  const state = { appRole: "admin", roleMetiers: [], userId: "self" };
  const { Sidebar } = load("components/sidebar.tsx", {
    "next/navigation": { usePathname: () => "/dashboard", useRouter: () => ({ replace() {} }) },
    "next/link": { default: ({ children, ...props }) => React.createElement("a", props, children), __esModule: true },
    "next/image": { default: ({ priority, ...props }) => React.createElement("img", props), __esModule: true },
    "@/lib/store": { useTeamStore: (select) => select(state) },
    "@/lib/supabase": { supabase: null },
    "@/components/notification-center": { NotificationCenter: () => null },
    "@/components/animated-tv-eye": { AnimatedTvEye: () => null },
  });
  const html = renderToStaticMarkup(React.createElement(Sidebar));
  assert.ok(html.includes('href="/redaction/suivi"')); assert.ok(html.includes('href="/redaction/repertoire"')); assert.ok(html.includes('href="/rapports"'));
  for (const [, href] of html.matchAll(/href="([^"#]+)"/g)) {
    const cleanPath = href.split("?")[0];
    const route = cleanPath.startsWith("/production/scanner/") ? "/production/scanner/[station]" : cleanPath.startsWith("/administration/") ? "/administration/[section]" : cleanPath;
    assert.ok(fs.existsSync(path.join(root, "app", route, "page.tsx")), `Page absente : ${href}`);
  }
  assert.ok(html.indexOf('aria-controls="main-navigation"') < html.indexOf('alt="TV+ Afrique"'));
});

test("Le Chef d’édition reçoit sa navigation dédiée sans commandes de direct", () => {
  const { getNavigationSections } = load("lib/navigation.ts");
  const sections = getNavigationSections("rh", ["chef_edition"]);
  const labels = sections.map((section) => section.label);
  const links = sections.flatMap((section) => section.items.map((item) => item.href));
  assert.ok(labels.includes("Mes éditions"));
  assert.ok(labels.includes("Sujets et reportages"));
  assert.ok(labels.includes("Scripts et lancements"));
  assert.ok(links.includes("/production/conducteurs"));
  assert.ok(links.includes("/rapports"));
  assert.ok(!links.some((href) => href.includes("/administration/")));
  const { canControlLive } = load("lib/production.ts");
  assert.equal(canControlLive("rh", ["chef_edition"]), false);
  assert.equal(canControlLive("rh", ["realisateur"]), true);
});

test("Le journaliste reçoit les accès de son espace, sans élargir les profils cumulant plusieurs fonctions", () => {
  const { getNavigationSections } = load("lib/navigation.ts");
  const journalistSections = getNavigationSections("rh", ["journaliste"]);
  const journalistLinks = journalistSections.flatMap((section) => section.items.map((item) => item.href));
  assert.ok(journalistSections.some((section) => section.label === "Mon espace"));
  assert.ok(journalistLinks.includes("/redaction/suivi"));
  assert.ok(journalistLinks.includes("/redaction?tab=missions"));
  assert.ok(journalistLinks.includes("/production/edition"));
  assert.ok(journalistLinks.includes("/archives"));

  const correspondentLinks = getNavigationSections("rh", ["correspondant"]).flatMap((section) => section.items.map((item) => item.href));
  assert.ok(correspondentLinks.includes("/redaction/suivi"));
  assert.ok(!correspondentLinks.includes("/archives"));

  const combinedSections = getNavigationSections("rh", ["journaliste", "presentateur"]);
  assert.ok(!combinedSections.some((section) => section.label === "Mon espace"));
  assert.ok(combinedSections.some((section) => section.items.some((item) => item.href === "/production/presentateur")));
});

test("Le présentateur reçoit sa navigation dédiée sans accès aux commandes de régie", () => {
  const { getNavigationSections } = load("lib/navigation.ts");
  const sections = getNavigationSections("rh", ["presentateur"]);
  const links = sections.flatMap((section) => section.items.map((item) => item.href));
  assert.ok(sections.some((section) => section.label === "Présentation & antenne"));
  assert.ok(links.includes("/production/presentateur"));
  assert.ok(links.includes("/production/antenne"));
  assert.ok(links.includes("/redaction/suivi"));
  assert.ok(!links.includes("/production/conducteurs"));
  assert.ok(!links.includes("/production/live"));
  const { canControlLive } = load("lib/production.ts");
  assert.equal(canControlLive("rh", ["presentateur"]), false);
});

test("Les widgets partagent le canal temps réel jusqu'au dernier démontage", async () => {
  let channels = 0; let removals = 0; let authSubscriptions = 0; const cleanups = [];
  const client = { auth: { getSession: async () => ({ data: { session: { access_token: "test" } } }), onAuthStateChange() { authSubscriptions++; return { data: { subscription: { unsubscribe() {} } } }; } },
    realtime: { setAuth: async () => {} }, channel() { channels++; return { on() { return this; }, subscribe() { return this; } }; }, removeChannel: async () => { removals++; } };
  const { useNewsroomRealtime } = load("lib/use-newsroom-realtime.ts", {
    react: { useRef: (value) => ({ current: value }), useEffect: (effect) => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); } },
    "@/lib/supabase": { supabase: client },
  });
  useNewsroomRealtime(() => {}); useNewsroomRealtime(() => {}, ["production_subjects"]);
  await new Promise(setImmediate);
  assert.equal(channels, 1); assert.equal(authSubscriptions, 1);
  cleanups[0](); assert.equal(removals, 0);
  cleanups[1](); assert.equal(removals, 1);
});
