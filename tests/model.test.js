const test=require("node:test"),assert=require("node:assert/strict"),M=require("../src/model.js");
test("rich object previews resolve filenames and system actors",()=>{
 assert.equal(M.preview({message:"{file}",messageParameters:{file:{type:"file",id:"123",name:"IMG.jpg"}}}),"📎 IMG.jpg");
 assert.equal(M.text({message:"{actor} ended the call",messageParameters:{actor:{name:"Alice"}}}),"Alice ended the call");
 assert.equal(M.files({messageParameters:{file:{type:"file",id:"javascript:x"}}}).length,0);
});
test("account identity and favorite sorting",()=>{
 assert.equal(M.own({actorType:"users",actorId:"x"},{username:"x"}),true);
 assert.equal(M.own({actorType:"guests",actorId:"x"},{username:"x"}),false);
 assert.deepEqual(M.visible([{displayName:"Alice",lastActivity:100},{displayName:"Bob",lastActivity:2,isFavorite:true}],"all","").map(x=>x.displayName),["Bob","Alice"]);
});
