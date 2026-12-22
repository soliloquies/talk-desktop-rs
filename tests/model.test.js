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
test("notification levels never alert muted rooms and respect mention-only policy",()=>{
 assert.equal(M.shouldNotify({notificationLevel:3,unreadMention:true}),false);
 assert.equal(M.shouldNotify({notificationLevel:2,unreadMention:false}),false);
 assert.equal(M.shouldNotify({notificationLevel:2,unreadMention:true}),true);
 assert.equal(M.shouldNotify({notificationLevel:0,type:1}),true);
 assert.equal(M.shouldNotify({notificationLevel:0,type:2,unreadMention:false}),false);
});
test("poll rich objects only accept a positive numeric ID",()=>{
 assert.equal(M.pollId({messageParameters:{poll:{type:"poll",id:"42"}}}),42);
 assert.equal(M.pollId({messageParameters:{poll:{type:"poll",id:"../../x"}}}),null);
 assert.equal(M.pollId({messageParameters:{poll:{type:"poll",id:"0"}}}),null);
});

test("archive filtering isolates archived conversations",()=>{const rows=[{token:"a",unreadMessages:1},{token:"b",isArchived:true,unreadMessages:2}];assert.deepEqual(M.visible(rows,"all","").map(x=>x.token),["a"]);assert.deepEqual(M.visible(rows,"archived","").map(x=>x.token),["b"]);});


test("ordinary message thread ids do not create standalone thread badges",()=>{
 assert.equal(M.threadRoot({id:5,threadId:5,isThread:false}),null);
 assert.equal(M.threadRoot({id:5,threadId:5,isThread:true,threadTitle:"",threadReplies:0}),null);
 assert.equal(M.threadRoot({id:5,threadId:5,isThread:true,threadTitle:"Topic",threadReplies:0}),5);
});
test("read receipts require server marker and capability",()=>{
 const m={id:10};assert.equal(M.receipt(m,{lastCommonReadMessage:10},true),"read");
 assert.equal(M.receipt(m,{lastCommonReadMessage:9},true),"sent");
 assert.equal(M.receipt(m,{lastCommonReadMessage:0},true),"sent");
 assert.equal(M.receipt(m,{lastCommonReadMessage:99},false),"sent");
});

test("pagination accepts decreasing cursors and stops on invalid or repeated values",()=>{assert.equal(M.nextCursor(50,null),50);assert.equal(M.nextCursor(12,50),12);assert.equal(M.nextCursor(50,50),null);assert.equal(M.nextCursor(75,50),null);assert.equal(M.nextCursor(null,50),null);});

test('date range follows local calendar and includes end day',()=>{
 const r=M.dateBounds('2026-12-01','2026-12-02');
 assert.ok(M.inRange({timestamp:r.fromTs},r));assert.ok(M.inRange({timestamp:r.untilTs-1},r));assert.equal(M.inRange({timestamp:r.untilTs},r),false);
 assert.throws(()=>M.dateBounds('2026-12-03','2026-12-01'));assert.throws(()=>M.dateBounds('2026-02-30',''));
});
test('location coordinates are validated and map target is fixed',()=>{
 const p=M.location({messageParameters:{object:{type:'geo-location',latitude:'0',longitude:'56.78',name:'Place'}}});
 assert.deepEqual(p,{lat:0,lon:56.78,name:'Place'});assert.match(M.mapLink(p),/^https:\/\/www\.openstreetmap\.org\//);
 assert.equal(M.location({messageParameters:{object:{type:'location',latitude:'91',longitude:'0'}}}),null);
});
test('pending message matches exact server reference and own actor, never only text',()=>{
 const p={referenceId:"abc",actorId:"demo",message:"same"};
 assert.ok(M.confirmedSend(p,{referenceId:"abc",actorId:"demo",actorType:"users"}));
 assert.equal(M.confirmedSend(p,{referenceId:"different",actorId:"demo",actorType:"users",message:"same"}),false);
 assert.equal(M.confirmedSend(p,{referenceId:"abc",actorId:"other",actorType:"users"}),false);
 assert.equal(M.confirmedSend({referenceId:null},{message:"same"}),false);
});
