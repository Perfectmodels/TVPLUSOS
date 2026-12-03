const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const Module = require("node:module");
const filename = path.resolve(__dirname, "../lib/conductor-templates.ts");
const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText;
const loaded = new Module(filename, module);
loaded.filename = filename;
loaded._compile(output, filename);
const { CONDUCTOR_TEMPLATES, DURATION_PRESETS, buildConductorTemplate } = loaded.exports;

test("all programmes from PHP have a model, plus the two requested additions", () => {
  assert.equal(CONDUCTOR_TEMPLATES.filter(t => t.source === "php").length, 8);
  assert.equal(CONDUCTOR_TEMPLATES.length, 10);
  assert.equal(new Set(CONDUCTOR_TEMPLATES.map(t => t.id)).size, 10);
});
test("all templates match the exact duration for every preset, including 12 hours", () => {
  for (const t of CONDUCTOR_TEMPLATES) {
    for (const minutes of [...new Set([...DURATION_PRESETS, t.minutes, 10, 61, 719])]) {
      const slots = buildConductorTemplate(t.id, minutes);
      assert.ok(slots.length > 0 && slots.length <= 200);
      assert.equal(slots.reduce((sum, s) => sum + s.duration_seconds, 0), minutes * 60);
      assert.ok(slots.every(s => Number.isInteger(s.duration_seconds) && s.duration_seconds > 0));
      assert.ok(slots.some(s => s.subject_type === "reportage"));
      assert.ok(slots.some(s => ["plateau", "interview"].includes(s.subject_type)));
    }
  }
});
test("unknown programmes and out-of-range durations are rejected", () => {
  for (const minutes of [0, 9, 720.5, 721, NaN]) assert.throws(() => buildConductorTemplate("parlons-en", minutes));
  assert.throws(() => buildConductorTemplate("unknown", 45));
});
