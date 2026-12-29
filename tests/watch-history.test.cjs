const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const context={exports:{},URL};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname,'../lib/watch-history.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,context);
const {watchPageParams,visibleWatchRow}=context.exports;
test('history accepts only bounded positive page and known status',()=>{
 assert.equal(watchPageParams('https://aos.test/?page=27&status=retenu').page,27);
 for(const q of ['page=-1','page=01','page=10000','page=1.1','status=not-valid'])assert.throws(()=>watchPageParams('https://aos.test/?'+q));
 assert.equal(watchPageParams('https://aos.test/?q=hello%25').q,'hello\\%');
});
test('nonmanager cannot see confidential names, links, notes or evidence',()=>{
 const item={title:'News',source_url:'https://private',source_label:'Real name',source_links:[{source_id:'a',source:{id:'a',name:'Real name',alias:'Source A',confidential:true,url:'https://secret',notes:'Private'}}],verifications:[{evidence_url:'https://private-evidence',notes:'Private note'}]};
 const v=visibleWatchRow(item,false);
 assert.equal(v.sources[0].name,'Source A');assert.equal(v.sources[0].url,'');assert.equal(v.sources[0].notes,'');assert.equal(v.source_url,'');assert.equal(v.source_label,'');assert.equal(v.verifications[0].evidence_url,'');assert.equal(v.verifications[0].notes,'');assert.ok(!JSON.stringify(v).includes('Real name'));
 const manager=visibleWatchRow(item,true);assert.equal(manager.source_url,item.source_url);assert.equal(manager.sources[0].name,'Real name');
});
test('unknown linked source fails closed, public editorial references remain visible',()=>{
 const item={source_url:'https://example.org',source_label:'Publisher',verifications:[]};
 assert.equal(visibleWatchRow({...item,source_links:[{source_id:'unknown',source:null}]},false).source_url,'');
 assert.equal(visibleWatchRow({...item,source_links:[]},false).source_url,item.source_url);
});
