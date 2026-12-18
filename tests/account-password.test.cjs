const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
const raw=fs.readFileSync(path.resolve(__dirname,"../lib/account-password.ts"),"utf8");
const m={exports:{}};
new Function("module","exports",ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m,m.exports);
const {validAccountPassword:valid}=m.exports;
test("admin account: requires 12 characters and respects 72-byte password limit",()=>{
 assert.equal(valid("UnMotDePasse-2026"),true);
 assert.equal(valid("short"),false);
 assert.equal(valid(" ".repeat(12)),false);
 assert.equal(valid("x".repeat(72)),true);
 assert.equal(valid("x".repeat(73)),false);
 assert.equal(valid("é".repeat(37)),false);
 assert.equal(valid("validPassword\0"),false);
 assert.equal(valid(null),false);
});
