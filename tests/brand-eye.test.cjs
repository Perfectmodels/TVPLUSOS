const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root=path.resolve(__dirname,"..");
const read=(p)=>fs.readFileSync(path.join(root,p),"utf8");
test("all brand-eye entry points reuse the PHP iris",()=>{
  assert.match(read("app/page.tsx"),/<OpticalIris\s+speaking=/);
  assert.match(read("app/login/page.tsx"),/<OpticalIris\b/);
  assert.match(read("components/admin-control-center.tsx"),/<OpticalIris\b/);
  assert.match(read("components/sidebar.tsx"),/<AnimatedTvEye\s+compact/);
  assert.match(read("components/animated-tv-eye.tsx"),/<OpticalIris\s+compact=/);
  assert.match(read("app/welcome-eye.css"),/regard-eye-741555bffeba\.jpg/);
  assert.ok(fs.existsSync(path.join(root,"public/images/regard-eye-741555bffeba.jpg")));
  assert.match(read("components/optical-iris.tsx"),/tvos-regard-ring-one/);
  assert.match(read("app/layout.tsx"),/welcome-eye\.css/);
});
