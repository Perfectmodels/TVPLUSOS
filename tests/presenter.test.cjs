const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.join(__dirname, "..");

function load(file, overrides = {}) {
  const module = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  new Function("require", "module", "exports", source)(
    (name) => {
      if (name in overrides) return overrides[name];
      if (name.startsWith("@/")) return load(name.slice(2) + ".ts", overrides);
      if (name.startsWith("./")) return load(path.join(path.dirname(file), name) + ".ts", overrides);
      return require(name);
    },
    module,
    module.exports,
  );
  return module.exports;
}

function builder(data, error = null, calls = []) {
  return {
    select(columns) { calls.push(["select", columns]); return this; },
    eq(column, value) { calls.push(["eq", column, value]); return this; },
    is(column, value) { calls.push(["is", column, value]); return this; },
    in(column, value) { calls.push(["in", column, value]); return this; },
    order(column, options) { calls.push(["order", column, options]); return this; },
    limit(value) { calls.push(["limit", value]); return this; },
    maybeSingle: async () => ({ data, error }),
    then(resolve, reject) { return Promise.resolve({ data, error }).then(resolve, reject); },
  };
}

const request = (method = "GET", body) => new Request("https://example.test/api", {
  method,
  ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
});

test("L’aperçu présentateur ne retourne que les émissions affectées et n’expose pas les coordonnées des invités", async () => {
  const calls = [];
  const assignedConductors = [{
    id: "assigned-show", name: "Journal du soir", air_date: "2026-11-10",
    presenter_id: "presenter-user", updated_at: "2026-11-09T12:00:00Z",
  }];
  const subjects = [{
    id: "subject-1", conductor_id: "assigned-show", title: "Lancement",
    angle: "", show_name: "Journal du soir", subject_type: "lancement",
    workflow_state: "a_ecrire", broadcast_at: null, duration_seconds: 45,
    guest_names: [], script: "Bonsoir.", presenter_ready: false, position: 0,
    live_state: "en_attente", actual_started_at: null, actual_ended_at: null,
    actual_duration_seconds: null, updated_at: "2026-11-09T12:00:00Z",
  }];
  const guestRows = [{
    id: "guest-1", name: "Invitée", show_name: "Journal du soir", air_date: "2026-11-10",
    stage: "confirmed", email: "private@example.test", phone: "000",
  }];
  const client = {
    from(table) {
      calls.push(["from", table]);
      if (table === "production_conductors") return builder(assignedConductors, null, calls);
      if (table === "production_subjects") return builder(subjects, null, calls);
      if (table === "production_guests") return builder(guestRows, null, calls);
      throw new Error(`Unexpected table ${table}`);
    },
  };
  const route = load("app/api/production/presenter/overview/route.ts", {
    "@/lib/admin-api": {
      authorizeProduction: async () => ({
        appRole: "rh",
        roleMetiers: ["presentateur"],
        userId: "presenter-user",
        client,
      }),
    },
  });

  const response = await route.GET(request());
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(payload.conductors.map((conductor) => conductor.id), ["assigned-show"]);
  assert.deepEqual(payload.subjects.map((subject) => subject.id), ["subject-1"]);
  assert.equal(payload.guests[0].name, "Invitée");
  assert.equal("email" in payload.guests[0], false);
  assert.equal("phone" in payload.guests[0], false);
  assert.ok(calls.some((call) => call[0] === "eq" && call[1] === "presenter_id" && call[2] === "presenter-user"));
  assert.ok(calls.some((call) => call[0] === "select" && call[1] === "id, name, show_name, air_date, stage"));
  assert.ok(!calls.some((call) => call[0] === "select" && /email|phone/.test(call[1])));
});

test("Un présentateur ne peut pas ouvrir le conducteur d’un autre présentateur", async () => {
  let subjectRead = false;
  const client = {
    from(table) {
      if (table === "production_conductors") {
        return builder({
          id: "other-show", name: "Autre journal", air_date: "2026-11-10",
          presenter_id: "different-user", created_at: "2026-11-01T10:00:00Z",
          updated_at: "2026-11-01T10:00:00Z",
        });
      }
      subjectRead = true;
      throw new Error("Un conducteur non affecté ne doit pas charger ses séquences.");
    },
  };
  const route = load("app/api/production/conductors/[conductorId]/route.ts", {
    "@/lib/admin-api": {
      authorizeProduction: async () => ({
        appRole: "rh",
        roleMetiers: ["presentateur"],
        userId: "presenter-user",
        client,
      }),
    },
  });

  const response = await route.GET(request(), { params: { conductorId: "11111111-1111-4111-8111-111111111111" } });
  assert.equal(response.status, 404);
  assert.equal(subjectRead, false);
});

test("L’API des invités borne le présentateur à ses émissions et masque les coordonnées", async () => {
  const conductors = [{
    id: "assigned-show", name: "Journal du soir", air_date: "2026-11-10",
  }];
  const subjects = [{
    conductor_id: "assigned-show", show_name: "Journal du soir",
  }];
  const guests = [
    { id: "own-guest", name: "Invitée affectée", show_name: "Journal du soir", air_date: "2026-11-10", stage: "confirmed", confirmed_at: null, qr_issued_at: null, created_at: "2026-11-09T10:00:00Z", email: "private@example.test", phone: "000" },
    { id: "other-guest", name: "Autre invitée", show_name: "Autre émission", air_date: "2026-11-10", stage: "confirmed", confirmed_at: null, qr_issued_at: null, created_at: "2026-11-09T10:00:00Z", email: "other@example.test", phone: "111" },
  ];
  const client = {
    from(table) {
      if (table === "production_conductors") return builder(conductors);
      if (table === "production_subjects") return builder(subjects);
      if (table === "production_guests") return builder(guests);
      throw new Error(`Unexpected table ${table}`);
    },
  };
  const route = load("app/api/production/guests/route.ts", {
    "@/lib/admin-api": {
      authorizeProduction: async () => ({
        appRole: "rh",
        roleMetiers: ["presentateur"],
        userId: "presenter-user",
        client,
      }),
    },
  });

  const response = await route.GET(request());
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(payload.guests.map((guest) => guest.id), ["own-guest"]);
  assert.equal("email" in payload.guests[0], false);
  assert.equal("phone" in payload.guests[0], false);
});

test("Le script d’une séquence prête ou en validation reste verrouillé côté serveur", async () => {
  let updateCalled = false;
  const client = {
    from(table) {
      if (table === "production_subjects") {
        return {
          select() { return this; },
          eq() { return this; },
          is() { return this; },
          maybeSingle: async () => ({
            data: {
              id: "subject-1",
              conductor_id: "assigned-show",
              jri_id: null,
              workflow_state: "montage",
              script: "Texte validé.",
              presenter_ready: true,
            },
            error: null,
          }),
          update() { updateCalled = true; return this; },
        };
      }
      if (table === "production_conductors") return builder({ presenter_id: "presenter-user" });
      throw new Error(`Unexpected table ${table}`);
    },
  };
  const route = load("app/api/production/subjects/[subjectId]/route.ts", {
    "@/lib/admin-api": {
      authorizeProduction: async () => ({
        appRole: "rh",
        roleMetiers: ["presentateur"],
        userId: "presenter-user",
        client,
      }),
    },
  });

  const response = await route.PATCH(request("PATCH", { script: "Texte modifié." }), {
    params: { subjectId: "11111111-1111-4111-8111-111111111111" },
  });
  assert.equal(response.status, 409);
  assert.equal(updateCalled, false);
});
