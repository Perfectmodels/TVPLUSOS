const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const root=path.join(__dirname,"..");
function load(file,mocks={},env={}){
 const module={exports:{}};const source=ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 new Function("require","module","exports","process",source)(name=>name in mocks?mocks[name]:name.startsWith("@/")?load(name.slice(2)+".ts",mocks,env):name.startsWith("./")?load(path.join(path.dirname(file),name)+".ts",mocks,env):require(name),module,module.exports,{env});return module.exports;
}
const types=load("lib/types.ts"),catalog=load("lib/role-catalog.ts"),navigation=load("lib/dashboard-navigation.ts"),policy=load("lib/account-role-policy.ts"),workspaces=load("lib/workspaces.ts"),production=load("lib/production.ts"),web=load("lib/web-planning.ts");
test("Référentiel unique : 20 fonctions, cinq services, hiérarchie sans cycle et espaces complets",()=>{
 assert.equal(types.ROLE_KEYS.length,20);assert.equal(catalog.ORDERED_ROLES.length,20);assert.equal(new Set(catalog.ORDERED_ROLES).size,20);
 for(const role of types.ROLE_KEYS){assert.ok(catalog.ROLE_CATALOG[role]);assert.ok(workspaces.WORKSPACES[role].types.length);const seen=new Set();let at=role;while(at){assert.ok(!seen.has(at));seen.add(at);at=catalog.ROLE_CATALOG[at].reportsTo;}}
 assert.equal(catalog.ROLE_CATALOG.chef_service_web.reportsTo,"directeur_information");assert.equal(catalog.ROLE_CATALOG.community_manager.reportsTo,"chef_service_web");
 assert.equal(catalog.ROLE_CATALOG.monteur.reportsTo,"responsable_production");
});
test("La fonction principale pilote la connexion, y compris lorsque l'utilisateur possède des privilèges techniques",()=>{
 for(const role of types.ROLE_KEYS){assert.equal(navigation.defaultDashboard("pointeur",[role],role),"/roles/"+role);assert.equal(navigation.defaultDashboard("admin",[role],role),"/roles/"+role);}
 assert.equal(navigation.defaultDashboard("admin",[],null),"/dashboard");assert.equal(navigation.defaultDashboard("en_attente",["community_manager"],"community_manager"),"/login");
 assert.deepEqual(types.normalizeRoleMetiers(["community_manager","chef_service_web"],"chef_service_web"),["chef_service_web","community_manager"]);
});
test("L'activation, l'administration et le métier restent indépendants",()=>{
 assert.equal(policy.effectiveAccountRole(["chef_service_web"],false,true),"en_attente");
 assert.equal(policy.effectiveAccountRole(["responsable_rh"],true,false),"rh");
 assert.equal(policy.effectiveAccountRole(["pole_innovation_tech"],true,false),"pointeur");
 assert.equal(policy.effectiveAccountRole(["responsable_rh"],true,true),"admin");
 const suspended=policy.accessFields({enabled:false,technicalAdmin:true},["chef_service_web"]);
 assert.equal(suspended.role,"en_attente");assert.equal(suspended.technicalAdmin,true);
 assert.equal(policy.accessFields({enabled:true},["chef_service_web"],suspended).role,"admin");
 assert.equal(policy.accessFields({role:"rh"},["journaliste"]).role,"pointeur");
 assert.equal(policy.accessFields({enabled:"false"},["journaliste"]),null);
});
test("Les 20 fonctions ont un menu dédié et les nouveaux droits restent limités",()=>{
 assert.ok(navigation.roleDashboardTools("pointeur",["chef_service_web"],"chef_service_web").some(t=>t.href==="/numerique/planning"));
 assert.ok(navigation.roleDashboardTools("rh",["responsable_rh"],"responsable_rh").some(t=>t.href==="/collaborateurs"));
 assert.ok(navigation.roleDashboardTools("pointeur",["redacteur_web"],"redacteur_web").some(t=>t.href==="/cms"));
 assert.ok(!production.canControlLive("pointeur",["responsable_production"]));
 assert.ok(!production.canAccessProductionModule("pointeur",["chef_service_web"],"writing"));
 assert.ok(!production.canAccessProductionModule("pointeur",["chef_service_web"],"digital",["digital"]));
 assert.ok(!navigation.roleDashboardTools("pointeur",["community_manager"],"chef_service_web").length);
});
test("La supervision des tâches ne vaut pas accès à l'espace métier d'un tiers",()=>{
 assert.ok(catalog.canSuperviseTasks(["chef_service_web"],"redacteur_web"));
 assert.ok(catalog.canSuperviseTasks(["responsable_production"],"monteur"));
 assert.ok(!catalog.canSuperviseTasks(["chef_service_web"],"journaliste"));
 assert.ok(!catalog.canSuperviseTasks(["president_directeur_general"],"responsable_rh"));
 assert.ok(!navigation.canOpenRole("pointeur",["chef_service_web"],"redacteur_web"));
});
test("Le registre Web ne permet pas à un collaborateur de réaffecter ou modifier une tâche d'autrui",()=>{
 const slot=web.WEB_SLOTS[0],id="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222";
 const old={1:{...web.blankEntry(slot),owner:"Noemi",ownerId:id}},mine={...old[1],receipt:"recu"};
 assert.equal(web.validateEntries(old)[1].ownerId,id);
 assert.ok(web.validWebChanges(old,{1:mine},id,false));
 assert.ok(!web.validWebChanges(old,{1:mine},other,false));
 assert.ok(!web.validWebChanges(old,{1:{...mine,ownerId:other}},id,false));
 assert.ok(!web.validWebChanges(old,{1:{...mine,owner:"Autre"}},id,false));
 assert.ok(web.validWebChanges(old,{1:{...mine,ownerId:other}},id,true));
 assert.ok(!web.validWebChanges({},old,id,false));
 assert.equal(web.validateEntries({1:{...mine,ownerId:"malformed"}}),null);
});
test("Seul le chef du service Web peut transmettre à la Direction",async()=>{
 for(const role of ["community_manager","redacteur_web","responsable_production"]){
 const context={appRole:"pointeur",roleMetiers:[role],deniedModules:[],userId:"test",client:{from(){throw Error("Accès DB interdit dans ce test")}}};
 const route=load("app/api/web-planning/route.ts",{"@/lib/admin-api":{authorizeUser:async()=>context}});
 const response=await route.POST(new Request("https://example.test/api/web-planning",{method:"POST",body:"{}"}));assert.equal(response.status,403);
 }
});
