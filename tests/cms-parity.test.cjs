const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTs(relative) {
  const filename = path.join(__dirname, "..", relative);
  const source = fs.readFileSync(filename,"utf8");
  const transpiled=ts.transpileModule(source,{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},
  }).outputText;
  const mod={exports:{}};
  new Function("require","module","exports",transpiled)(require,mod,mod.exports);
  return mod.exports;
}

test("Article TV+ Afrique : la conversion des blocs conserve le texte et échappe le HTML préexistant",()=>{
  const {cmsArticleToHtml}=loadTs("lib/cms-article-html.ts");
  const html=cmsArticleToHtml([
    {type:"heading",content:"Une <actualité>"},
    {type:"paragraph",content:"Texte & analyse"},
    {type:"quote",content:"« Témoignage »"},
    {type:"image",content:"",url:"https://example.org/image.png",alt:"Une couverture"},
  ]);
  assert.match(html,/<h2>Une &lt;actualité&gt;<\/h2>/);
  assert.match(html,/<p>Texte &amp; analyse<\/p>/);
  assert.match(html,/<blockquote>« Témoignage »<\/blockquote>/);
  assert.match(html,/src="https:\/\/example.org\/image.png"/);
});

test("Le contenu HTML demandé par l'éditeur est conservé dans un unique bloc headless",()=>{
  const {cmsArticleToHtml,articleBody,articleWordCount}=loadTs("lib/cms-article-html.ts");
  const value="<h2>Journal TV+</h2><p>Information complète et sourcée.</p>";
  assert.deepEqual(articleBody(value),[{type:"html",content:value}]);
  assert.equal(cmsArticleToHtml(articleBody(value)),value);
  assert.equal(articleWordCount("<p>Deux mots</p>"),2);
});

test("L'aperçu HTML est sandboxé et les URLs de métadonnées excluent les schémas dangereux",()=>{
  const {previewDocument,safeArticleUrl}=loadTs("lib/cms-article-html.ts");
  const html=previewDocument("<h2>Titre</h2>");
  assert.match(html,/Content-Security-Policy/);
  assert.match(html,/default-src/);
  assert.throws(()=>safeArticleUrl("javascript:alert(1)"));
  assert.throws(()=>safeArticleUrl("data:text/html,hello"));
  assert.equal(safeArticleUrl("https://www.tvplusafrique.com/"),"https://www.tvplusafrique.com/");
});
