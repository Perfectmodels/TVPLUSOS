const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
const source=fs.readFileSync(path.resolve(__dirname,"../lib/prompter-geometry.ts"),"utf8");
const m={exports:{}};
new Function("module","exports",ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m,m.exports);
const {fitPrompt}=m.exports;
test("prompteur: conserve une fenêtre dans la zone visible",()=>{
 const r=fitPrompt({x:9999,y:-999,w:520,h:410},1280,800);
 assert.equal(r.x,752);assert.equal(r.y,8);assert.equal(r.w,520);
});
test("prompteur: limite la taille sur mobile",()=>{
 const r=fitPrompt({x:500,y:500,w:800,h:800},360,640);
 assert.deepEqual(r,{w:344,h:624,x:8,y:8});
});
test("prompteur: taille minimale exploitable",()=>{
 const r=fitPrompt({x:0,y:0,w:20,h:20},1280,800);
 assert.deepEqual(r,{w:320,h:260,x:8,y:8});
});
