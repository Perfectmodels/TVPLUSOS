const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(path, dependencies = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, '..', path), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, require: (name) => dependencies[name], Intl, Date, URL, Set });
  return exports;
}
const workflow = load('lib/digital-workflow.ts');
const permissions = load('lib/digital-permissions.ts');
test('Les compteurs distinguent corrections, validation, programmation et publication', () => {
  const counts = workflow.digitalCounts(['brouillon', 'en_preparation', 'refusee', 'a_valider', 'validee', 'programmee', 'publiee'].map(status => ({status})));
  assert.equal(counts.preparation, 3); assert.equal(counts.validation, 1); assert.equal(counts.scheduled, 1); assert.equal(counts.published, 1);
});
test('Le calendrier utilise le jour local de Lagos près de minuit UTC', () => assert.equal(workflow.digitalDay('2026-11-09T23:30:00Z'), '2026-11-10'));
test('Un brouillon ne peut pas sauter la validation', () => assert.equal(workflow.DIGITAL_TRANSITIONS.brouillon.includes('publiee'), false));
test('Onze trames éditoriales distinctes', () => assert.equal(new Set(workflow.DIGITAL_TEMPLATES.map(([name]) => name)).size, 11));
test('Le cumul de fonctions conserve les permissions éditoriales', () => {
  assert.equal(permissions.isDigitalContributor('membre', ['community_manager']), true);
  assert.equal(permissions.isDigitalContributor('membre', ['community_manager', 'chef_edition']), false);
  assert.equal(permissions.isDigitalContributor('admin', ['community_manager']), false);
});
function publicationRoute(overrides = {}) {
  const current = { id:'id', title:'Titre', body:'Texte', status:'validee', created_by:'user', scheduled_at:null, published_url:'', updated_at:'2026-11-09T10:00:00Z', ...overrides.current };
  let update;
  const builder = { select(){return this}, eq(){return this}, is(){return this}, update(value){update=value; return this}, async maybeSingle(){return {data: update ? {...current, ...update} : current, error:null}} };
  const route = load('app/api/editorial/publications/route.ts', {
    'next/server': {NextResponse:{json:(body, options = {}) => ({body, status:options.status ?? 200})}},
    '@/lib/admin-api': {authorizeProduction: async () => ({client:{from:()=>builder}, userId:'user', appRole:'admin', roleMetiers:[]})},
    '@/lib/editorial': {canManageEditorial:()=>true},
    '@/lib/digital': {PUBLICATION_STATUSES:['brouillon','a_valider','validee','programmee','publiee'].map(value=>({value})), isDigitalValue:(items,value)=>items.some(item=>item.value===value)},
    '@/lib/types': {hasBusinessRole:()=>false}, '@/lib/notifications':{notifyUsers:async()=>{}}, '@/lib/digital-workflow':workflow,
  });
  return {patch: (body) => route.PATCH({json: async()=>({publicationId:'123e4567-e89b-42d3-a456-426614174000', ...body})}), changes:()=>update};
}
test('Le serveur refuse une publication sans confirmation manuelle', async () => assert.equal((await publicationRoute().patch({status:'publiee', publishedUrl:'https://example.com/post'})).status, 400));
test('Le serveur refuse un lien non HTTP', async () => assert.equal((await publicationRoute().patch({status:'publiee', manualConfirmation:true, publishedUrl:'javascript:alert(1)'})).status, 400));
test('Le serveur consigne une publication réellement confirmée', async () => {
  const route = publicationRoute(); const response = await route.patch({status:'publiee', manualConfirmation:true, publishedUrl:'https://example.com/post'});
  assert.equal(response.status, 200); assert.ok(route.changes().published_at);
});
test('Une modification du texte approuvé invalide son approbation', async () => {
  const route=publicationRoute(); assert.equal((await route.patch({body:'Nouveau texte'})).status,200); assert.equal(route.changes().status,'a_valider'); assert.equal(route.changes().validated_at,null);
});
test('Une date ne peut pas être retirée à une publication programmée', async () => assert.equal((await publicationRoute({current:{status:'programmee',scheduled_at:'2026-11-10T12:00:00Z'}}).patch({scheduledAt:null})).status,400));

test("La validation exige les sept contrôles", async () => assert.equal((await publicationRoute({current:{status:"a_valider"}}).patch({status:"validee", validationChecks:[]})).status,400));
test("Les contrôles validés sont consignés avec leur auteur et date", async () => { const route=publicationRoute({current:{status:"a_valider"}}); assert.equal((await route.patch({status:"validee", validationChecks:workflow.DIGITAL_CHECKS.map(check=>check.key)})).status,200); assert.equal(route.changes().validated_by,"user"); assert.ok(route.changes().validated_at); assert.match(route.changes().review_note,/Droits de réutilisation/); });

function cmsRoute(author = 'user', status = 'brouillon') {
  let update;
  const current = {id:'id', title:'Titre', author_id:author, status, version:1};
  const builder = {select(){return this}, eq(){return this}, is(){return this}, order(){return this}, insert:async()=>({error:null}), update(value){update=value; return this}, async maybeSingle(){return {data:{...current,...update},error:null}}};
  return load('app/api/cms/contents/[contentId]/route.ts', {
    'next/server':{NextResponse:{json:(body, options={})=>({body,status:options.status??200})}},
    '@/lib/admin-api':{authorizeUser:async()=>({client:{from:()=>builder},userId:'user',appRole:'membre',roleMetiers:['community_manager']})},
    '@/lib/cms':{CMS_CONTENT_STATUSES:['a_valider','validee'].map(value=>({value})),isCmsValue:(items,value)=>items.some(item=>item.value===value)},
    '@/lib/digital-permissions':permissions,
  });
}
const cmsParams={params:{contentId:'123e4567-e89b-42d3-a456-426614174000'}};
test('Le CM peut modifier son brouillon CMS', async()=>assert.equal((await cmsRoute().PATCH({json:async()=>({title:'Nouveau titre'})},cmsParams)).status,200));
test('Le CM ne peut pas modifier le CMS d’un autre auteur', async()=>assert.equal((await cmsRoute('autre').PATCH({json:async()=>({title:'Nouveau titre'})},cmsParams)).status,403));
test('Le CM ne peut pas valider un article', async()=>assert.equal((await cmsRoute().PATCH({json:async()=>({status:'validee'})},cmsParams)).status,403));
test('Le CM ne peut pas modifier un article déjà validé', async()=>assert.equal((await cmsRoute('user','validee').PATCH({json:async()=>({title:'Nouveau titre'})},cmsParams)).status,403));
test('Le CM ne peut pas archiver un article', async()=>assert.equal((await cmsRoute().DELETE({},cmsParams)).status,403));
test('Le CM ne peut pas consulter les détails CMS d’un autre auteur', async()=>assert.equal((await cmsRoute('autre').GET({},cmsParams)).status,403));
