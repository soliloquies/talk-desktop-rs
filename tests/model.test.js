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

test("reaction transport events stay hidden but ordinary emoji and real system notices remain visible",()=>{
 for(const kind of ["reaction","reaction_deleted","reaction_revoked"]){
  assert.ok(M.isTimelineMutation({systemMessage:kind,message:"😂",messageType:"system"}));
 }
 assert.equal(M.isTimelineMutation({message:"😂",messageType:"comment"}),false);
 assert.equal(M.isTimelineMutation({systemMessage:"call_ended",messageType:"system"}),false);
});
test("reaction snapshots merge idempotently into loaded originals and preserve replies",()=>{
 const original={id:1,actorType:"users",message:"hello",parent:{id:99},reactions:{"😂":1},reactionsSelf:["😂"]};
 const rows=new Map([[1,original]]);
 const event={id:2,systemMessage:"reaction",parent:{id:1,reactions:{"😂":2},reactionsSelf:["😂"]}};
 M.mergeMessage(rows,event);M.mergeMessage(rows,event);
 assert.deepEqual(rows.get(1).reactions,{"😂":2});
 assert.deepEqual(rows.get(1).parent,{id:99});
 assert.equal(rows.get(2),event);
 M.mergeMessage(rows,{id:3,systemMessage:"reaction_revoked",parent:{id:1,reactions:{},reactionsSelf:[]}});
 assert.deepEqual(rows.get(1).reactions,{});assert.deepEqual(rows.get(1).reactionsSelf,[]);
 M.mergeMessage(rows,{id:4,systemMessage:"reaction_deleted",parent:{id:2,reactions:{"😂":8}}});
 assert.equal(rows.get(2),event);
 M.mergeMessage(rows,{id:5,systemMessage:"reaction",parent:{id:777,reactions:{"😂":1}}});
 assert.equal(rows.has(777),false);
 M.mergeMessage(rows,{id:6,systemMessage:"reaction",parent:{id:1}});
 assert.deepEqual(rows.get(1).reactions,{});
});

test("media LRU uses byte and item budgets, expiry, and per-key removal",()=>{
 let now=0;const c=new M.MediaCache(2,12,100,()=>now);
 c.set("a:1","aaa");c.set("b:1","bbb");assert.equal(c.bytes,12);
 assert.equal(c.get("a:1"),"aaa");c.set("a:2","ccc");
 assert.equal(c.get("b:1"),undefined);assert.equal(c.get("a:1"),"aaa");
 c.set("a:1","x");assert.equal(c.bytes,8);
 c.set("large","0123456789");assert.equal(c.size,2);
 now=101;assert.equal(c.get("a:1"),undefined);
 assert.equal(c.delete("a:2"),true);assert.equal(c.bytes,0);
});
test("bounded work starts at most four accounts and processes them all",async()=>{
 let active=0,peak=0;const completed=[];
 await M.boundedEach(Array.from({length:20},(_,i)=>i),4,async i=>{
  active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,1));completed.push(i);active--;
 });
 assert.equal(peak,4);assert.equal(completed.length,20);assert.equal(new Set(completed).size,20);
});
test("performance samples are bounded and percentiles use elapsed milliseconds",()=>{
 const r=new M.TimingSamples(4);for(let i=1;i<=6;i++)r.add("sync",i);
 r.add("sync",NaN);r.add("sync",-10);
 assert.deepEqual(r.summary(),{sync:{samples:4,p50_ms:4,p95_ms:6}});
});

test("edit ownership uses authenticated room ID and never login alias when present",()=>{
 const account={username:"login@example.com"},room={actorType:"users",actorId:"uid-1",readOnly:0};
 const original={id:5,messageType:"comment",actorType:"users",actorId:"uid-1",message:"hello"};
 assert.equal(M.canEdit(original,account,room),true);
 assert.equal(M.canEdit({...original,actorId:account.username},account,room),false);
 assert.equal(M.canEdit({...original,actorType:"guests"},account,room),false);
 assert.equal(M.canEdit(original,account,{...room,readOnly:1}),false);
 assert.equal(M.canEdit({...original,messageType:"comment_deleted"},account,room),false);
 assert.equal(M.canEdit({...original,isEditable:false},account,room),false);
 assert.equal(M.canEdit({...original,message:"{file}",messageParameters:{file:{type:"file",id:"1"}}},account,room),false);
 assert.equal(M.editText({message:"hi {mention}",messageParameters:{mention:{type:"user",id:"alice",name:"Alice"}}}),"hi @alice");
 const messages=new Map([[5,{...original,parent:{id:4}}]]);
 M.mergeMessage(messages,{id:6,systemMessage:"message_edited",messageType:"system",parent:{id:5,message:"updated",lastEditTimestamp:123}});
 assert.equal(messages.get(5).message,"updated");assert.equal(messages.get(5).parent.id,4);
 assert.equal(M.isTimelineMutation(messages.get(6)),true);
});
