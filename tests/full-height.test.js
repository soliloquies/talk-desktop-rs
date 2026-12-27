"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
test("native Mac overlay is preserved; Windows override keeps same main dimensions and identity",()=>{
 const base=JSON.parse(read("src-tauri/tauri.conf.json")).app.windows[0];
 const win=JSON.parse(read("src-tauri/tauri.windows.conf.json")).app.windows[0];
 assert.equal(base.titleBarStyle,"Overlay");assert.equal(base.hiddenTitle,true);
 assert.equal(win.decorations,false);
 for(const k of ["width","height","minWidth","minHeight","label","title","dragDropEnabled"])assert.equal(win[k],base[k]);
 const capability=JSON.parse(read("src-tauri/capabilities/main.json"));
 assert.deepEqual(capability.windows,["main"]);
 for(const p of ["minimize","close","start-resize-dragging","toggle-maximize"])assert.ok(capability.permissions.includes("core:window:allow-"+p));
});
test("old titlebar and active push diagnostics are absent; Talk signaling retained",()=>{
 const html=read("src/index.html"),script=read("src/diagnostics.js"),rust=read("src-tauri/src/diagnostics.rs");
 for(const p of ["src/index.html","src/modern.css","src/slate-aqua.css","src/diagnostics.js"])assert.doesNotMatch(read(p),/macTitlebar/);
 assert.doesNotMatch(html+script+rust,/diagPush|pushEndpoint|push_endpoint|probe_push|\/push\/ws|connect_async/);
 assert.match(html,/diagSignal/);assert.match(script,/signalStatus/);assert.match(rust,/cloud\/capabilities/);
 assert.match(script,/15000/);assert.match(rust,/Duration::from_secs\(8\)/);
 assert.equal((html.match(/class="windowControlSlot(?: mainWindowSlot)?"/g)||[]).length,3);
});
test("version is aligned and full-height styles/scripts are loaded",()=>{
 const version=JSON.parse(read("package.json")).version;
 assert.equal(version,JSON.parse(read("src-tauri/tauri.conf.json")).version);
 assert.match(read("src-tauri/Cargo.toml"),new RegExp('version = "'+version.replace(/\./g,"\\.")+'"'));
 assert.match(read("src/index.html"),/full-height\.css/);assert.match(read("src/index.html"),/full-height\.js/);
 assert.match(read("src/full-height.css"),/\.app\{height:100%/);
});
