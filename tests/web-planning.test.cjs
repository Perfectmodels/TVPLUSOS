const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const root=path.join(__dirname,"..");
function load(file,overrides={}){
 const module={exports:{}};const full=path.join(root,file);
 const source=ts.transpileModule(fs.readFileSync(full,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("require","module","exports",source)(name=>name in overrides?overrides[name]:name.startsWith("@/")?load(name.slice(2)+".ts",overrides):name.startsWith("./")?load(path.join(path.dirname(file),name)+".ts",overrides):require(name),module,module.exports);return module.exports;
}
const p=load("lib/web-planning.ts");
test("Fiche reproduite avec ses 45 créneaux, doublons horaires et trois publications clients",()=>{
 assert.equal(p.WEB_SLOTS.length,45);assert.equal(p.WEB_SLOTS[0].time,"07:30");assert.equal(p.WEB_SLOTS[44].time,"22:15");
 assert.equal(p.WEB_SLOTS.filter(s=>s.time==="09:45").length,2);assert.equal(p.WEB_SLOTS.filter(s=>s.time==="16:00").length,2);assert.equal(p.WEB_SLOTS.filter(s=>s.client).length,3);
});
test("Une diffusion sur Facebook seulement est partielle, et le taux exclut les créneaux non applicables",()=>{
 let slot=p.WEB_SLOTS[6],entry=p.blankEntry(slot);entry.receipt="recu";entry.channels.facebook.status="publie";
 const other=p.blankEntry(p.WEB_SLOTS[10]);other.receipt="non_applicable";other.note="Aucune prestation client ce jour";
 let entries={[slot.id]:entry,11:other};assert.equal(p.slotStatus(slot,entry),"Partiel");assert.equal(p.stats(entries).partial,1);assert.equal(p.stats(entries).applicable,44);
 entry.channels.tiktok.status="publie";assert.equal(p.slotStatus(slot,entry),"Publié");assert.equal(p.stats(entries).complete,1);
});
test("Les motifs sont nécessaires en cas de non réception ou non diffusion",()=>{
 const s=p.WEB_SLOTS[0],e=p.blankEntry(s);e.receipt="non_recu";assert.deepEqual(p.reportIssues({1:e}),[1]);e.note="Support non remis";assert.deepEqual(p.reportIssues({1:e}),[]);
});
test("Validation serveur refuse protocole dangereux, créneaux inventés et publication sans support reçu",()=>{
 const s=p.WEB_SLOTS[0],e=p.blankEntry(s);assert.ok(p.validateEntries({1:e}));assert.equal(p.validateEntries({99:e}),null);
 e.channels.facebook.url="javascript:alert(1)";assert.equal(p.validateEntries({1:e}),null);e.channels.facebook.url="https://example.com/";
 e.channels.facebook.status="publie";assert.equal(p.validateEntries({1:e}),null);e.receipt="recu";assert.ok(p.validateEntries({1:e}));
});
test("Date Libreville et dates invalides",()=>{assert.equal(p.localDate(new Date("2026-12-28T23:00:00Z")),"2026-12-29");assert.equal(p.validDate("2026-02-30"),false);assert.equal(p.validDate("2026-12-28"),true)});
const request=(path="",body=null)=>new Request("https://example.test/api/web-planning?date=2026-12-28"+path,body?{method:"POST",body:JSON.stringify(body)}:{});
const context=(roles=[],deniedModules=[],appRole="pointeur")=>({appRole,roleMetiers:roles,deniedModules,userId:"test",client:{from(){throw Error("Unexpected data access")}}});
test("Les droits serveur refusent la lecture et l'écriture aux autres métiers et les restrictions sont respectées",async()=>{
 for(const a of [context(["journaliste"]),context(["community_manager"],["digital"]),context(["president_directeur_general"],["reports"])]){
  const route=load("app/api/web-planning/route.ts",{"@/lib/admin-api":{authorizeUser:async()=>a}});
  assert.equal((await route.GET(request())).status,403);assert.equal((await route.GET(request("&view=direction"))).status,403);assert.equal((await route.PUT(request("",{date:"2026-12-28"}))).status,403);
 }
});
test("Direction n'a accès qu'aux bilans transmis et non au brouillon",async()=>{
 const a=context(["president_directeur_general"]);let queried=[];
 a.client.from=table=>{queried.push(table);return {select(){return this},eq(){return this},order(){return this},limit:async()=>({data:[],error:null})}};
 const route=load("app/api/web-planning/route.ts",{"@/lib/admin-api":{authorizeUser:async()=>a}});
 assert.equal((await route.GET(request())).status,403);assert.equal((await route.GET(request("&view=direction"))).status,200);assert.deepEqual(queried,["web_daily_reports"]);
 assert.equal((await route.POST(request("",{date:"2026-12-28",revision:1}))).status,403);
});
test("Le PDF reprend la fiche intégrale, les observations et la signature",()=>{
 const e=p.blankEntry(p.WEB_SLOTS[0]);e.receipt="non_recu";e.content="Support du journal";e.note="Support manquant";
 const pdf=load("lib/web-planning-pdf.ts").webPlanningPdf("2026-12-28",{1:e},"Manque de matériel",p.WEB_SLOTS,"Noemi","Brouillon de test");
 const str=Buffer.from(pdf).toString("latin1");assert.ok(str.startsWith("%PDF-1.4"));assert.ok(str.includes("Support manquant"));assert.ok(str.includes("Noemi"));assert.ok(str.includes("22:15"));assert.ok(str.includes("Manque de matériel"));
 if(process.env.TEST_WEB_PDF)fs.writeFileSync(process.env.TEST_WEB_PDF,pdf);
});
test("Facebook et Digital/Web diffusés, statut WhatsApp bloqué : publication partielle même sans lien public",()=>{
 const e=p.blankEntry(p.WEB_SLOTS[0]);e.receipt="recu";e.channels.facebook={status:"publie",url:"https://example.com/",note:"",publishedAt:"2026-12-28T10:20:00Z"};e.channels.whatsapp_digital={status:"publie",url:"",note:"Vérifié dans le groupe",publishedAt:"2026-12-28T10:21:00Z"};e.channels.whatsapp_status={status:"non_diffuse",url:"",note:"Erreur de diffusion"};
 const entries=p.validateEntries({1:e});assert.ok(entries);assert.equal(p.slotStatus(p.WEB_SLOTS[0],entries["1"]),"Partiel");assert.equal(p.stats(entries).channels.find(c=>c.label==="WhatsApp Digital/Web").published,1);assert.deepEqual(p.reportIssues(entries),[]);
});
