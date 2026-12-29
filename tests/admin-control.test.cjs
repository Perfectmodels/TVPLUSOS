const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const root = path.join(__dirname, "..");
function load(file, mocks = {}, env = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  new Function("require", "module", "exports", "process", code)((name) => name==="server-only"?{}:name in mocks ? mocks[name] : name.startsWith("@/") ? load(name.slice(2) + ".ts", mocks, env) : name.startsWith("./") ? load(path.join(path.dirname(file),name)+".ts",mocks,env) : require(name), module, module.exports, { env });
  return module.exports;
}
function fixture({ refused = false, failedTable, env, tableRows = {} } = {}) {
  const calls = [];
  const client = { from(table) {
    const query = { table, operations: [] }; calls.push(query);
    const result = { data: tableRows[table] ?? [], count: failedTable === table ? null : 3, error: failedTable === table ? { message: "Test source unavailable" } : null };
    const builder = { then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); } };
    for (const method of ["select", "is", "eq", "neq", "lt", "not", "gte", "ilike", "order", "range", "limit"]) builder[method] = (...args) => { query.operations.push([method, ...args]); return builder; };
    return builder;
  }, storage: { listBuckets: async () => ({ data: [], error: null }) } };
  const route = load("app/api/admin/control/route.ts", { "@/lib/admin-api": { authorizeAdmin: async () => refused ? { response: new Response(JSON.stringify({ error: "Accès refusé" }), { status: 403 }) } : { client, appRole: "admin", roleMetiers: [], userId: "admin" } } }, env);
  return { calls, route };
}
const request = (query = "") => new Request(`https://example.test/api/admin/control?${query}`);

test("Le centre de contrôle refuse tout accès non administrateur avant de lire les données", async () => {
  const { calls, route } = fixture({ refused: true });
  assert.equal((await route.GET(request())).status, 403); assert.equal(calls.length, 0);
});
test("Un groupe filtré ne lit que sa source et respecte la pagination", async () => {
  const { calls, route } = fixture();
  const body = await (await route.GET(request("view=records&group=validation_cms&page=2"))).json();
  assert.equal(body.groups.length, 1); assert.equal(body.groups[0].key, "validation_cms"); assert.equal(calls.length, 1);
  assert.ok(calls[0].operations.some(([method, column, value]) => method === "eq" && column === "status" && value === "a_valider"));
  assert.ok(calls[0].operations.some(([method, start, end]) => method === "range" && start === 20 && end === 39));
});
test("Une source indisponible reste distincte de zéro", async () => {
  const { route } = fixture({ failedTable: "cms_contents" });
  const body = await (await route.GET(request())).json();
  assert.equal(body.groups.find((group) => group.key === "validation_cms").total, null);
  assert.equal(body.groups.find((group) => group.key === "incidents").total, 3);
});
test("Les émissions sont filtrées sur la journée sélectionnée", async () => {
  const { calls, route } = fixture(); await route.GET(request("view=records&group=emissions&date=2026-11-09"));
  assert.ok(calls[0].operations.some(([method, column, value]) => method === "eq" && column === "air_date" && value === "2026-11-09"));
});
test("Le centre d'actions exclut les simples sujets et conducteurs", async () => {
  const { route } = fixture(); const body = await (await route.GET(request("view=records&actionsOnly=true"))).json();
  assert.ok(body.groups.every((group) => !["sujets", "emissions"].includes(group.filter)));
});
test("Les groupes, dates et bornes de pagination non valides sont refusés", async () => {
  for (const query of ["group=unknown", "page=-1", "page=1001", "date=2026-02-30", "sort=secret", "filter=unknown"]) {
    const { route, calls } = fixture(); assert.equal((await route.GET(request(query))).status, 400); assert.equal(calls.length, 0);
  }
});
test("Une recherche vide ne déclenche pas un inventaire complet", async () => {
  const { route, calls } = fixture(); const body = await (await route.GET(request("view=search&q="))).json();
  assert.deepEqual(body.groups, []); assert.equal(calls.length, 0);
});
test("La supervision ne divulgue jamais les clés de configuration", async () => {
  const { route } = fixture({ env: { GROQ_API_KEY: "private-provider-secret", SUPABASE_SERVICE_ROLE_KEY: "private-database-secret", GUEST_QR_SECRET: "private-qr-secret-01234567890123456789" } });
  const response = await route.GET(request("view=system")); const body = await response.json(); const text = JSON.stringify(body);
  assert.ok(!text.includes("private-provider-secret")); assert.ok(!text.includes("private-database-secret")); assert.ok(!text.includes("private-qr-secret"));
  assert.equal(body.services.find((service) => service.key === "database").status, "ok");
  assert.equal(body.services.find((service) => service.key === "ai").status, "non_verifie");
});
test("La navigation administrateur comporte dix espaces, dont Pilot, sans destination dupliquée", () => {
  const { getNavigationSections, isNavigationItemActive } = load("lib/navigation.ts");
  const sections = getNavigationSections("admin", []); assert.equal(sections.length, 10); assert.ok(sections.some(section=>section.key==="pilot" && section.items.some(item=>item.href==="/pilot")));
  const hrefs = sections.flatMap((section) => section.items.map((item) => item.href)); assert.equal(hrefs.length, new Set(hrefs).size);
  assert.ok(isNavigationItemActive("/redaction?tab=missions", "/redaction", "missions"));
  assert.ok(!isNavigationItemActive("/redaction?tab=conferences", "/redaction", "missions"));
  assert.ok(!getNavigationSections("rh", ["journaliste"]).some((section) => section.key === "systeme"));
  assert.deepEqual(getNavigationSections("en_attente", []), []);
});
test("Les compteurs incomplets et les préférences corrompues ne sont pas présentés comme valides", () => {
  const { groupTotal, isStoredControlFilters } = load("lib/admin-control.ts");
  assert.equal(groupTotal([{ filter: "sujets", total: 3 }, { filter: "sujets", total: null }], "sujets"), null);
  assert.equal(isStoredControlFilters({ filter: "all", group: "", date: "2026-11-09", q: "", sort: "date" }), true);
  assert.equal(isStoredControlFilters({ filter: "all", group: "injected-table", date: "2026-11-09", q: "", sort: "date" }), false);
  assert.equal(isStoredControlFilters(null), false);
});
test("Une alerte ouvre la supervision qui contient son action de traitement", async () => {
  const { route } = fixture({ tableRows: { production_alerts: [{ id: "alert", title: "Alerte de recette", severity: "urgent", created_at: "2026-11-09T08:00:00Z" }] } });
  const body = await (await route.GET(request("view=records&group=incidents"))).json();
  assert.equal(body.groups[0].items[0].href, "/production/supervision");
  assert.ok(fs.existsSync(path.join(root, "app/production/supervision/page.tsx")));
});
