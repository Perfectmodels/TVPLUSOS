const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const source = fs.readFileSync(require("node:path").join(__dirname, "../lib/newsroom.ts"), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const context = { exports: {}, Intl, Date };
vm.runInNewContext(compiled, context);
const { nextStage, dailyMetrics, workDay, isWorkDate } = context.exports;
const profile = { id: "jri", nom: "Journaliste", role_metier: "journaliste", role_metiers: ["journaliste", "presentateur"] };
const item = (overrides = {}) => ({ id: "sujet", title: "Sujet", kind: "reportage", channel: "antenne", work_date: "2026-11-09", stage: "propose", proposed_by: "jri", proposed_at: "2026-11-09T08:00:00Z", assigned_to: "jri", published_at: null, ...overrides });

test("Le parcours reportage conserve terrain, retour, montage et habillage", () => {
  let stage = "propose";
  const stages = [];
  while (stage) { stages.push(stage); stage = nextStage({ stage, kind: "reportage", channel: "antenne" }); }
  assert.equal(stages.join(","), "propose,affecte,terrain,retour_terrain,montage,habillage,publication,publie");
});
test("Articles, cabine et formats interactifs ne nécessitent pas de terrain", () => {
  for (const kind of ["article", "cabine", "sondage", "ca_alors", "question_du_jour", "quiz"]) assert.equal(nextStage({ stage: "affecte", kind }), "publication");
  for (const kind of ["enquete", "reportage", "reel", "no_comment"]) assert.equal(nextStage({ stage: "affecte", kind }), "terrain");
});
test("La journée de travail bascule à minuit UTC+1", () => {
  assert.equal(workDay(new Date("2026-11-08T22:59:59Z")), "2026-11-08");
  assert.equal(workDay(new Date("2026-11-08T23:00:00Z")), "2026-11-09");
});
test("Affecter un sujet ne crée pas une proposition pour son destinataire", () => {
  const m = dailyMetrics(profile, [item({ proposed_by: "chef" })], "2026-11-09");
  assert.equal(m.proposed, 0);
  assert.equal(m.assigned, 1);
});
test("Les objectifs JRI et cabine sont indépendants pour un profil cumulé", () => {
  const m = dailyMetrics(profile, [item(), item({ id: "second" }), item({ kind: "cabine", stage: "publie", published_at: "2026-11-09T12:00:00Z" }), item({ channel: "digital", kind: "article" })], "2026-11-09");
  assert.equal(m.jri, true); assert.equal(m.presenter, true);
  assert.equal(m.proposed, 2); assert.equal(m.cabin, 1); assert.equal(m.published, 1);
});
test("Une cabine simplement prête ne satisfait pas l'objectif", () => {
  assert.equal(dailyMetrics(profile, [item({ kind: "cabine", stage: "publication" })], "2026-11-09").cabin, 0);
});
test("Une publication tardive compte à la date réelle, pas à sa date de planification", () => {
  const delayed = item({ kind: "cabine", work_date: "2026-11-08", proposed_at: "2026-11-08T12:00:00Z", published_at: "2026-11-08T23:30:00Z" });
  const m = dailyMetrics(profile, [delayed], "2026-11-09");
  assert.equal(m.assigned, 0); assert.equal(m.cabin, 1); assert.equal(m.published, 1);
  assert.equal(dailyMetrics(profile, [delayed], "2026-11-08").cabin, 0);
});
test("Les dates impossibles et les valeurs injectables sont refusées", () => {
  for (const value of ["2026-02-30", "2026-13-01", "2026-11-09,stage.eq.publie", "", null]) assert.equal(isWorkDate(value), false);
  assert.equal(isWorkDate("2028-02-29"), true);
});
