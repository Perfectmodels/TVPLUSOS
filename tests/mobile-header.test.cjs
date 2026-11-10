const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

const root = path.join(__dirname, "..");
const source = (file) => fs.readFileSync(path.join(root, file), "utf8");

function loadPageHeader() {
  const output = ts.transpileModule(source("components/page-header.tsx"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", output)(require, module, module.exports);
  return module.exports.PageHeader;
}

test("La barre secondaire peut être masquée sur mobile sans perdre les actions bureau", () => {
  const PageHeader = loadPageHeader();
  const html = renderToStaticMarkup(
    React.createElement(PageHeader, {
      mobileHidden: true,
      title: "Vue générale",
      actions: React.createElement("button", { type: "button" }, "Actualiser"),
    }),
  );
  assert.match(html, /hidden md:flex/);
  assert.match(html, /md:sticky md:top-0/);
  assert.doesNotMatch(html, /sticky top-16/);
  assert.match(html, /Actualiser/);
});

test("Les autres pages conservent un titre, mais sans second bandeau sticky sur mobile", () => {
  const PageHeader = loadPageHeader();
  const html = renderToStaticMarkup(React.createElement(PageHeader, { title: "Veille", description: "Suivi" }));
  assert.match(html, /class="flex mobile-page-header/);
  assert.match(html, /md:sticky/);
  assert.match(html, /hidden max-w-3xl/);
  const css = source("app/globals.css");
  assert.match(css, /\.mobile-page-header__actions > \* \{\s*width: auto;/);
});

test("Les commandes mobiles des deux tableaux de bord restent accessibles dans le contenu", () => {
  const admin = source("components/admin-control-center.tsx");
  assert.match(admin, /<PageHeader mobileHidden/);
  assert.match(admin, /id="control-date-mobile"/);
  assert.match(admin, /aria-label=\{loading \? "Actualisation en cours" : "Actualiser le tableau de bord"\}/);
  assert.match(admin, /md:hidden" role="group" aria-label="Supervision du jour"/);

  const production = source("components/production-overview.tsx");
  assert.match(production, /<header className="hidden md:sticky/);
  assert.match(production, /aria-label="Filtres et alertes du tableau de bord"/);
  assert.match(production, /className="flex flex-wrap items-center gap-2 md:hidden"/);
});
