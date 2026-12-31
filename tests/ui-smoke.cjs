const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {version}=require('../package.json');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(version=>{
   const messages=Array.from({length:50},(_,i)=>({id:i+1,actorType:'users',actorId:i%2?'demo':'alice',actorDisplayName:i%2?'Demo':'Alice',threadId:i+1,isThread:false,message:i===49?'{file}':i===48?'**[Product](https://example.org/path?q=1)**':'Message '+i,timestamp:1766000000+i*120,messageParameters:i===49?{file:{type:'file',id:'123',name:'example.jpg'}}:{}}));
   messages[47].parent={id:47,actorDisplayName:'Alice',message:'Earlier reply'};
   messages[4].reactions={'👍':2};messages[4].reactionsSelf=[];
   const reactionParent={...messages[0],reactions:{'😂':1},reactionsSelf:['😂']};
   messages.push({id:51,messageType:'system',systemMessage:'reaction',message:'😂',timestamp:1766006000,parent:reactionParent},
     {id:52,messageType:'system',systemMessage:'reaction_deleted',message:'Reaction deleted',timestamp:1766006001,parent:{id:51}},
     {id:53,messageType:'system',systemMessage:'reaction_revoked',message:'Reaction revoked',timestamp:1766006002,parent:{id:51}},
     {id:54,messageType:'comment',actorType:'users',actorId:'alice',actorDisplayName:'Alice',message:'😂',timestamp:1766006003});
   window.__reactionDelta=[];window.__holdPreview=true;
   const rooms=Array.from({length:25},(_,i)=>({token:'room'+i,displayName:'Test conversation '+i,lastActivity:1766000000-i*100,unreadMessages:i%3,isFavorite:i===0,lastCommonReadMessage:50,lastMessage:messages[49]}));
   window.__calls=[];const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1kAAAAASUVORK5CYII=';window.__TAURI__={core:{invoke:async(cmd,args)=>{window.__calls.push({cmd,args}); if(cmd==='app_version')return version;if(cmd==='accounts')return [{id:'a',username:'demo',server:'https://example.invalid:8443/'},{id:'b',username:'second',server:'https://example.invalid:9443/'}];if(cmd==='list_rooms')return rooms.map(r=>({...r,actorType:'users',actorId:args.id==='a'?'demo':'second'}));if(cmd==='get_messages')return {items:[...messages,...window.__reactionDelta,...(window.__earlyEcho?[window.__earlyEcho]:[])],next:null};if(cmd==='messages_since')return [...window.__reactionDelta.filter(m=>m.id>args.after),...(window.__earlyEcho?[window.__earlyEcho]:[])];if(cmd==='chat_action'&&args.action==='edit'){if(window.__denyEdit)throw Error('Nextcloud returned HTTP 403');const i=messages.findIndex(m=>m.id===args.messageId);if(i<0)throw Error('HTTP 404');messages[i]={...messages[i],message:args.value,lastEditTimestamp:Math.floor(Date.now()/1000)};return {id:89,systemMessage:'message_edited',messageType:'system',parent:{...messages[i]}};}if(cmd==='chat_action'&&args.action==='delete'){if(window.__denyDelete)throw Error('Nextcloud returned HTTP 403');const i=messages.findIndex(m=>m.id===args.messageId);if(i>=0)messages[i]={id:args.messageId,timestamp:messages[i].timestamp,messageType:'comment_deleted',message:'Message deleted'};return {id:90,systemMessage:'message_deleted',messageType:'system',parent:{id:args.messageId}};}if(cmd==='reaction_details')return [{actorDisplayName:'Alice',actorId:'alice'}];if(cmd==='message_reminder'){if(args.action==='set')window.__reminder=args.timestamp;if(args.action==='remove')window.__reminder=null;if(args.action==='get'&&!window.__reminder)throw Error('HTTP 404');return {timestamp:window.__reminder};}if(cmd==='calendar_list'){return [{href:'/remote.php/dav/calendars/'+args.id+'/personal/',name:'Personal '+args.id,writable:true,components:['VEVENT','VTODO']},{href:'/remote.php/dav/calendars/'+args.id+'/shared/',name:'Shared read-only',writable:false,components:['VEVENT']}];}if(cmd==='calendar_events'){const today=new Date();const date=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');return {events:args.component==='VTODO'?[{title:'Dated task',start:date,allDay:true,editable:false,kind:'VTODO'}]:args.calendar.endsWith('/shared/')?[{title:'External event',start:date,allDay:true,editable:false}]:[{title:'Test calendar event',start:date+'T09:00:00',end:date+'T10:00:00',href:args.calendar+'sample.ics',etag:'"abc"',editable:true,description:'Event notes',reminder:15}],skipped:0};}if(cmd==='calendar_save'){if(window.__calendarConflict)throw Error('CalDAV HTTP 412 — event changed on server; refresh first');return null;}if(cmd==='indexed_history_search'){return args.cursor===null?{hits:[{id:9001,title:'Alice',snippet:'<b>Old server hit</b>'}],next:'25'}:{hits:[{id:9002,title:'Alice',snippet:'Second server hit'}],next:null};}if(cmd==='history_search'){await new Promise(r=>setTimeout(r,1500));return args.before===null?{matches:[messages[0]],scanned:50,next:9002}:{matches:[{...messages[0],id:9001,timestamp:1775001600,message:'Old match outside the timeline'}],scanned:15,next:null};}if(cmd==='thread_list')return [{thread:{id:9,roomToken:args.token,title:'Test thread',numReplies:2},first:messages[8]}];if(cmd==='thread_messages')return args.before===null?{items:[{...messages[8],threadId:9}],next:9}:{items:[],next:null};if(cmd==='message_context')return {items:[{...messages[0],id:args.messageId-1,timestamp:1775001400,message:'Earlier context'},{...messages[0],id:args.messageId,timestamp:1775001600,message:args.messageId===9001?'Old match outside the timeline':'Shared message context'},{...messages[0],id:args.messageId+1,timestamp:1775001800,message:'Later context'}],next:null};if(cmd==='mention_candidates')return [{id:'alice',label:'Alice'}];if(cmd==='shared_items')return {file:[messages[49]],media:[messages[49]],location:[{...messages[0],id:77,message:'{object}',messageParameters:{object:{type:'geo-location',latitude:'12.34',longitude:'56.78',name:'Test location'}}}]};if(cmd==='map_preview')return {image:png,x:50,y:50};if(cmd==='shared_page'){const high=args.before===null?200:args.before-1;const low=Math.max(76,high-24);if(high<76)return {items:[],next:null};const items=Array.from({length:high-low+1},(_,i)=>{const id=high-i;return {...messages[49],id,messageParameters:{file:{type:'file',id:String(id+1000),name:'history-'+id+'.jpg'}}};});return {items,next:low};}if(cmd==='create_poll')return {id:3};if(cmd==='connectivity_probe'){const down=window.__diagnosticDown;return {server:{status:down?'error':'online',detail:down?'API check failed':'Authenticated API responded',latencyMs:42}};}if(cmd==='server_capabilities')return {capabilities:{spreed:{features:['reactions','edit-messages','delete-messages','talk-polls','rich-object-list-media','chat-read-status','threads','chat-get-context','chat-reference-id','rich-object-delete','silent-send','remind-me-later']}}};if(cmd==='image_data'){if(args.kind==='preview'){while(window.__holdPreview)await new Promise(r=>setTimeout(r,20));await new Promise(r=>setTimeout(r,300));return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAHgAAAC0CAMAAABokBgvAAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAGwUExURVZ7ild7ild8ilh8ilh9i1l9i1l+i1p+i1p/i1t/jFyAjF2BjF6CjV+CjV+DjWCDjWCEjmGEjmKFjmOGjmOGj2SHj2WIj2aJkGeKkGiKkGiKkWmLkWqMkWuNkmyOkm2Pkm6Pk26Qk2+Qk2+Rk3CRk3CRlHGSlHKTlHOTlHOUlXSUlXSVlXWVlXWWlXaWlnaXlneXlneYlniYl3mZl3qZl3qal3uamHubmHybmHycmH2cmH2dmX6dmX+emYCfmYCfmoGgmoKhmoOhm4Oim4Sim4Wjm4aknIelnIimnYmnnYqnnYqonYuonoypno2qno2qn46rn4+sn5Csn5CtoJGtoJGuoJKuoJKvoJOvoZOwoZSwoZWxoZaxopayopeyopezopizo5i0o5m0o5m1o5q1o5q2pJu2pJy3pJ24pJ24pZ64pZ65pZ+5pZ+6paC6pqG7pqK8pqO9p6S+p6W/p6W/qKa/qKfAqKjBqanCqarDqarDqqvEqqzFqq3Fqq3Gq67Gq67Hq6/Hq7DIrLHJrLLKrLPKrbPLrbTLrbTMrbXMrbXNrrbNrrbOrrfOrrjPr////8rMCeoAAAABYktHRI/1AoP5AAAAB3RJTUUH6gwbDTAvRaw3IgAAAYxJREFUeNrlzWcCCAQAgNEv2atIyCoZZZOtjMpeZY+QQkb2yspIZMSZHeP98C7w6r3zAdIApA+RBiINQhqMNARpKNIwpOGIi0cgLh6JuHgU0mikj5A+RhqDNBZx8SdI45A+RVw8HnHxBMTFE5E+Q5qENBlx8RTExVMRF09DXPw50hdI05G+RJqBNBNpFtJsxMVfIX2NNAdpLtI8pPlIC5AWIi1CWoy0BOkbpKWIi5chLUdagbQSaRXSaqQ1SN8ifYe0FnHxOqT1SBsQF3+PuPgHpB+RNiJtQly8GXHxFsTFWxEXb0PajrQDaSfi4l2Ii3cj/YT0M+LiPUh7kfYh7Uc6gHQQ6RDSYaQjSEcRF/+CdAzpONIJpF+RTiL9hvQ70imk00hnkP5AOou4+BzSeaQLSH8iXUS6hHQZ6Qri4quIi68hLr6OuPgG0k2kW0i3ERf/hbj4DuLiu0j3kO4jLn6A9DfSQ6RHSI+RniAu/gdx8VPExf8iPUN6jvQf0gukl0ivkF4j/Y/0Bukt8g5cnT5CillzvgAAACV0RVh0ZGF0ZTpjcmVhdGUAMjAyNi0xMi0yN1QxMzo0ODo0NyswMDowMIRd580AAAAldEVYdGRhdGU6bW9kaWZ5ADIwMjYtMTItMjdUMTM6NDg6NDcrMDA6MDD1AF9xAAAAKHRFWHRkYXRlOnRpbWVzdGFtcAAyMDI2LTEyLTI3VDEzOjQ4OjQ3KzAwOjAwohV+rgAAAABJRU5ErkJggg==';}return png;}if(cmd==='original_image')return png;if(cmd==='send_message'){const m={id:100+window.__calls.filter(x=>x.cmd==='send_message').length,actorType:'users',actorId:'demo',actorDisplayName:'Demo',message:args.message,referenceId:args.referenceId,silent:args.silent,timestamp:1766010000};if(window.__echoSend){window.__earlyEcho=m;setTimeout(()=>void refreshMessages({force:true}),100);await new Promise(r=>setTimeout(r,2200));}else await new Promise(r=>setTimeout(r,650));return m;}if(cmd==='desktop_integration')return {autostart:!!window.__loginStart,shortcut:true};if(cmd==='set_autostart'){window.__loginStart=args.enabled;return args.enabled;}if(cmd==='take_navigation'){const next=window.__nav;window.__nav=null;return next||null;}if(cmd==='desktop_state')return {callsEnabled:true,trayEnabled:true,trayAvailable:true,calls:window.__mockCalls||[],messageNotifications:true,unreadCount:2};if(cmd==='dismiss_call'){window.__mockCalls=(window.__mockCalls||[]).filter(c=>c.id!==args.id||c.token!==args.token);return {}}if(cmd==='participants')return [{displayName:'Demo'},{displayName:'Alice'}];return {};}}};
 },version);
 await page.goto(require('node:url').pathToFileURL(require('node:path').resolve('src/index.html')).href);
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='ui_ready'));

 // Compare SVG center to its actual hit target, not text baseline or viewport.
 const assertCentered=async selector=>{
   const controls=page.locator(selector);
   for(let i=0;i<await controls.count();i++){
     const control=controls.nth(i);if(!await control.isVisible())continue;
     const g=await control.evaluate(el=>{const a=el.getBoundingClientRect(),svg=el.querySelector('svg.uiIcon');if(!svg)return null;const b=svg.getBoundingClientRect();return {id:el.id||el.className,dx:Math.abs(a.left+a.width/2-b.left-b.width/2),dy:Math.abs(a.top+a.height/2-b.top-b.height/2),w:a.width,h:a.height};});
     assert.ok(g&&g.dx<=1&&g.dy<=1&&g.w>=24&&g.h>=24,JSON.stringify(g));
   }
 };

 await page.locator('#accountRail .avatarAccount').first().waitFor();
 assert.equal(await page.locator('.rail .mark, #accountRail .accountShort').count(),0);
 assert.equal(await page.locator('#accountRail .avatarAccount').count(),2);
 assert.equal(await page.locator('#accountRail .profileAvatar').first().evaluate(e=>getComputedStyle(e).borderRadius),'50%');
 assert.equal(await page.locator('.workspaceTabs .navItem').count(),5);
 await page.locator('#rooms .room').first().waitFor();
 assert.ok(await page.evaluate(()=>document.querySelector('#rooms').getBoundingClientRect().bottom<=document.querySelector('.workspaceTabs').getBoundingClientRect().top+1));
 assert.ok(await page.evaluate(()=>new Set([...document.querySelectorAll('#rooms [data-avatar-tone]')].map(e=>e.dataset.avatarTone)).size>1));
 await page.locator('#accountRail .avatarAccount').nth(1).hover();
 await page.locator('#accountHint').waitFor();
 assert.match(await page.locator('#accountHint').innerText(),/second.*example\.invalid:9443/s);
 assert.equal(await page.locator('#accountRail .avatarAccount').first().getAttribute('aria-pressed'),'true');
 await page.mouse.move(400,50);await page.locator('#accountHint').waitFor({state:'hidden'});
 await page.locator('#archiveNav').click();assert.equal(await page.locator('#sidebarTitle').innerText(),'Archived');
 await page.locator('#workspaceHome').click();assert.equal(await page.locator('#sidebarTitle').innerText(),'Chats');
 const geometry=async()=>page.evaluate(()=>{const a=document.querySelector('.app').getBoundingClientRect(),r=document.querySelector('.rail').getBoundingClientRect(),s=document.querySelector('.sidebar').getBoundingClientRect(),m=document.querySelector('main').getBoundingClientRect();return [a.top,r.top,s.top,m.top,a.bottom,r.bottom,s.bottom,m.bottom,s.right,m.left];});
 const g=await geometry();assert.deepEqual(g.slice(0,4),[0,0,0,0]);assert.ok(g.slice(4,8).every(y=>y===720));assert.equal(g[8],g[9]);assert.equal(await page.locator('#macTitlebar').count(),0);
 const oldPlatform=await page.locator('html').getAttribute('data-platform');
 await page.locator('html').evaluate(el=>el.dataset.platform='mac');assert.deepEqual((await geometry()).slice(0,4),[0,0,0,0]);assert.ok(await page.locator('.railTitleSpace').evaluate(el=>el.getBoundingClientRect().height>=32));
 await page.locator('html').evaluate((el,p)=>el.dataset.platform=p,oldPlatform);
 await page.locator('#manage').click();
 await assertCentered('#closeManage');
 const assertChrome=async()=>{const colors=await page.evaluate(()=>['.rail','.sidebar','.sidebar footer','.threadHead','#composer','#messages'].map(s=>getComputedStyle(document.querySelector(s)).backgroundColor));assert.equal(new Set(colors.slice(0,3)).size,1);assert.notEqual(colors[0],colors[4]);assert.notEqual(colors[0],colors[3]);assert.equal(colors[5],'rgba(0, 0, 0, 0)');};
 const assertWallpaper=async(preset,theme)=>{const result=await page.evaluate(()=>{const main=getComputedStyle(document.querySelector('main')),preview=getComputedStyle(document.querySelector('.appearancePreview'));return {main:main.backgroundImage,preview:preview.backgroundImage,selected:document.documentElement.dataset.wallpaper,stored:localStorage.getItem('talkrs.chatWallpaper')};});assert.equal(result.selected,preset);assert.equal(result.stored,preset);assert.equal(result.main,result.preview);assert.match(result.main,new RegExp(preset+'-'+theme+'\\.png'));};
 await page.locator('[data-theme-choice=dark]').click();await assertChrome();await assertCentered('#closeManage');assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 await page.locator('#density').selectOption('compact');assert.equal(await page.locator('html').getAttribute('data-density'),'compact');
 await page.locator('#bubbleMode').uncheck();assert.equal(await page.locator('html').getAttribute('data-bubbles'),'false');
 await page.locator('#density').selectOption('comfortable');await page.locator('#bubbleMode').check();
 await page.locator('#chatTextSize').selectOption('16');assert.equal(await page.locator('html').getAttribute('data-chat-size'),'16');await page.locator('#chatTextSize').selectOption('14');
 await page.locator('#chatWallpaper').selectOption('gradient');assert.equal(await page.locator('html').getAttribute('data-wallpaper'),'gradient');
 await page.locator('#chatWallpaper').selectOption('plain');assert.equal(await page.locator('main').evaluate(e=>getComputedStyle(e).backgroundImage),'none, none');
 for(const preset of ['meadow','ocean','night']){await page.locator('#chatWallpaper').selectOption(preset);await assertWallpaper(preset,'dark');}
 await page.locator('[data-preset=sand]').click();assert.equal(await page.locator('html').getAttribute('data-wallpaper'),'sand');assert.equal(await page.locator('[data-preset=sand]').getAttribute('aria-pressed'),'true');
 await page.locator('#wallpaperStrength').evaluate(el=>{el.value="40";el.dispatchEvent(new Event("input",{bubbles:true}));});assert.equal(await page.evaluate(()=>localStorage.getItem('talkrs.wallpaperStrength')),'40');
 await page.locator('#wallpaperStrength').evaluate(el=>{el.value="100";el.dispatchEvent(new Event("input",{bubbles:true}));});
 await page.locator('#chatWallpaper').selectOption('meadow');
 await page.locator('[data-theme-choice=light]').click();await assertChrome();assert.equal(await page.locator('[data-theme-choice=light]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('[data-theme-choice=dark]').getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('.sidebar').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)');
 for(const preset of ['ocean','night','meadow']){await page.locator('#chatWallpaper').selectOption(preset);await assertWallpaper(preset,'light');}
 await page.screenshot({path:'ui-preview/settings-light.png'});
 assert.equal(await page.locator('#density').evaluate(e=>getComputedStyle(e).appearance),'none');
 assert.ok(await page.locator('#density').evaluate(e=>e.getBoundingClientRect().height>=40));
 await page.locator('[data-settings-page=accounts]').click();assert.equal(await page.locator('#accountList .accountRow').count(),2);
 await page.locator('#closeManage').click();
 await page.locator('#messages .emptyConversation').waitFor();await page.locator('#home').click();await page.locator('#messages .homePanel').waitFor();await page.locator('#workspaceHome').click();await page.locator('#messages .emptyConversation').waitFor();await page.locator('#rooms').getByRole('button',{name:/Test conversation 0/}).first().click();
 await page.locator('.message').first().waitFor();
 // Slow image decode must not change the preview geometry or steal the viewport.
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='image_data'&&x.args.kind==='preview'));
 await page.locator('#messages .thumbPlaceholder').waitFor();
 await page.locator('#messages').hover();await page.mouse.wheel(0,-50);
 await page.waitForFunction(()=>{const p=document.querySelector('#messages');return !followLatest&&p.scrollHeight-p.scrollTop-p.clientHeight>=20;});
 const snapshot=()=>page.evaluate(()=>{const p=document.querySelector('#messages'),r=p.querySelector('.imageThumb').getBoundingClientRect();return {top:p.scrollTop,height:p.scrollHeight,thumb:r.height,width:r.width};});
 const beforePreview=await snapshot();await page.evaluate(()=>window.__holdPreview=false);
 await page.locator('#messages .imageThumb img:not([hidden])').waitFor();await page.waitForTimeout(100);
 const afterPreview=await snapshot();
 assert.deepEqual({...afterPreview,width:beforePreview.width},beforePreview);
 assert.equal(afterPreview.width,140);
 assert.equal(await page.locator('#messages .imageThumb').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
 const quote=page.locator('[data-mid="48"] .quote');
 assert.equal(await quote.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(240, 237, 248)');
 assert.equal(await quote.getAttribute('aria-label'),'Show original message');
 await page.locator('#jumpBottom').click();
 await page.evaluate(()=>openHistoryMessage(25));await page.locator('[data-mid="25"].highlightMessage').waitFor();
 // A later row resizing must not recenter the previous search target.
 const historyTop=await page.evaluate(()=>document.querySelector('#messages').scrollTop);
 await page.locator('[data-mid="26"]').evaluate(e=>{e.style.minHeight='400px';});
 await page.waitForTimeout(100);
 assert.equal(await page.evaluate(()=>document.querySelector('#messages').scrollTop),historyTop);
 await page.locator('[data-mid="26"]').evaluate(e=>{e.style.minHeight='';});
 await page.locator('#jumpBottom').click();
 // Regression: mutation IDs stay in sync state but never become timeline bubbles.
 await page.locator('[data-mid="1"] .reaction').waitFor({state:'attached'});
 assert.equal(await page.locator('[data-mid="1"] .reaction').textContent(),'😂 1');
 assert.equal(await page.locator('[data-mid="51"],[data-mid="52"],[data-mid="53"]').count(),0);
 assert.match(await page.locator('[data-mid="54"] .bubble').textContent(),/😂/);
 const unchanged=await page.evaluate(async()=>{
   const row=document.querySelector('[data-mid="54"]'),roomNode=document.querySelector('#rooms .room'),rail=document.querySelector('#accountRail button');
   await refreshMessages({force:true});await refreshRooms();
   return {message:row===document.querySelector('[data-mid="54"]'),room:roomNode===document.querySelector('#rooms .room'),rail:rail===document.querySelector('#accountRail button')};
 });
 assert.deepEqual(unchanged,{message:true,room:true,rail:true});
 // Force refresh arriving during a request must survive until the current request completes.
 await page.waitForFunction(()=>!busyByGeneration.has(generation));
 await page.evaluate(async()=>{
   const original=window.__TAURI__.core.invoke;let release;
   window.__TAURI__.core.invoke=(cmd,args)=>cmd==='get_messages'&&!release?new Promise(r=>{release=()=>r(original(cmd,args));}):original(cmd,args);
   const before=window.__calls.filter(x=>x.cmd==='get_messages').length;
   const first=refreshMessages({force:true});await refreshMessages({force:true});release();await first;
   window.__TAURI__.core.invoke=original;
   window.__forcedBefore=before;
 });
 await page.waitForFunction(()=>window.__calls.filter(x=>x.cmd==='get_messages').length>=window.__forcedBefore+2&&!busyByGeneration.has(generation));

 await page.evaluate(async()=>{
   window.__reactionDelta=[{id:55,messageType:'system',systemMessage:'reaction_revoked',message:'Reaction revoked',timestamp:1766006004,parent:{id:1,reactions:{},reactionsSelf:[]}}];
   syncTicks=0;await refreshMessages();
 });
 await page.waitForFunction(()=>allMessages.has(55));
 assert.equal(await page.locator('[data-mid="55"],[data-mid="1"] .reaction').count(),0);
 assert.ok(await page.evaluate(()=>window.__calls.some(c=>c.cmd==='messages_since'&&c.args.after===54)));

 assert.equal(await page.locator('#composer').isVisible(),true);
 assert.equal(await page.locator('#call,#callReadiness,#browserCall,.callSetup').count(),0);
 await page.evaluate(()=>{window.__mockCalls=[{id:'a',token:'room0',name:'Test meeting',user:'demo'}];void refreshDesktop();});
 await page.getByText(/Test meeting.*Call \/ meeting active/).waitFor();
 await page.getByRole('button',{name:'Open conversation',exact:true}).click();
 assert.equal(await page.locator('#roomTitle').textContent(),'Test conversation 0');
 await page.getByRole('button',{name:'Dismiss',exact:true}).click();
 await page.locator('#callAlerts').waitFor({state:'hidden'});
 assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='dismiss_call'&&x.args.id==='a'&&x.args.token==='room0')));
 assert.equal(await page.evaluate(()=>window.__calls.filter(x=>['call_network_test','open_call','join_detected_call'].includes(x.cmd)).length),0);
 
 await page.locator('#toggleSidebar').click();assert.equal(await page.locator('#conversationSidebar').isVisible(),false);await page.locator('#toggleSidebar').click();assert.equal(await page.locator('#conversationSidebar').isVisible(),true);
 await page.locator('#filterToggle').click();await page.locator('#filterMenu').getByRole('button',{name:'Unread',exact:true}).click();assert.equal(await page.locator('#filterMenu').isVisible(),false);assert.equal(await page.locator('#activeFilter').isVisible(),true);await page.locator('#activeFilter').click();assert.equal(await page.locator('#activeFilter').isVisible(),false);
 await page.locator('#roomMenuToggle').click();await page.keyboard.press('Escape');assert.equal(await page.locator('#roomMenu').isVisible(),false);
 await page.locator('#composeMenuToggle').click();await page.keyboard.press('Escape');assert.equal(await page.locator('#composeMenu').isVisible(),false);
 await page.locator('#messages .imageThumb img:not([hidden])').waitFor();
 const bubbleColors=()=>page.evaluate(()=>['#messages .message:not(.mine):not(.system) .bubble','#messages .mine .bubble'].map(s=>getComputedStyle(document.querySelector(s)).backgroundColor));
 assert.deepEqual(await bubbleColors(),['rgb(255, 255, 255)','rgb(255, 255, 255)']);
 await page.screenshot({path:'ui-preview/workspace-light.png'});
 for(const preset of ['ocean','night']){await page.evaluate(p=>{storeSetting('chatWallpaper',p);applyTheme();},preset);await assertWallpaper(preset,'light');await page.screenshot({path:'ui-preview/wallpaper-'+preset+'-light.png'});}
 await page.evaluate(()=>{storeSetting('chatWallpaper','meadow');applyTheme();document.documentElement.dataset.theme='dark';});await assertWallpaper('meadow','dark');assert.deepEqual(await bubbleColors(),['rgb(41, 56, 70)','rgb(41, 56, 70)']);await page.waitForFunction(()=>getComputedStyle(document.querySelector('#messages .mine .quote')).backgroundColor==='rgb(32, 63, 91)'&&getComputedStyle(document.querySelector('.room.active')).backgroundColor==='rgb(43, 72, 99)');await page.screenshot({path:'ui-preview/workspace-dark.png'});await page.evaluate(()=>document.documentElement.dataset.theme='light');

 const atBottom=()=>page.evaluate(()=>{const p=document.querySelector('#messages');return p.scrollHeight-p.scrollTop-p.clientHeight<=2;});
 await page.waitForFunction(()=>{const p=document.querySelector('#messages');return p.scrollHeight-p.scrollTop-p.clientHeight<=2;});
 await page.locator('#messages .message').first().evaluate(e=>{e.style.minHeight='500px';});await page.waitForFunction(()=>{const p=document.querySelector('#messages');return p.scrollHeight-p.scrollTop-p.clientHeight<=2;});assert.ok(await atBottom());await page.locator('#messages .message').first().evaluate(e=>{e.style.minHeight='';});
 await page.locator('#messages').hover();await page.mouse.wheel(0,-650);await page.waitForFunction(()=>document.querySelector('#messages').scrollHeight-document.querySelector('#messages').scrollTop-document.querySelector('#messages').clientHeight>100);
 await page.locator('#messages .message').last().evaluate(e=>{e.style.minHeight='200px';});await page.waitForTimeout(100);assert.equal(await atBottom(),false);await page.locator('#messages .message').last().evaluate(e=>{e.style.minHeight='';});await page.locator('#jumpBottom').click();
 await page.getByRole('button',{name:'Conversation details'}).click();
 await assertCentered('#closeInfo');
 await page.getByRole('button',{name:'Members',exact:true}).click();await page.locator('#members').getByText('Alice',{exact:true}).waitFor();
 await page.locator('#closeInfo').click();
 await page.locator('#historySearch').click();await page.locator('#sideHistoryQuery').fill('Message');await page.getByRole('button',{name:'Choose from date'}).click();await page.getByLabel('Calendar year').selectOption('2026');await page.getByLabel('Calendar month').selectOption('3');await page.screenshot({path:'ui-preview/history-calendar.png'});await page.getByRole('button',{name:'2026-04-01',exact:true}).click();assert.equal(await page.getByLabel('From date',{exact:true}).inputValue(),'2026-04-01');await page.getByLabel('Date range').selectOption('all');assert.equal(await page.getByLabel('From date',{exact:true}).inputValue(),'');await page.getByLabel('From date',{exact:true}).fill('2025-01-01');await page.getByLabel('To date',{exact:true}).fill('2026-12-31');await page.locator('#sideHistoryForm').getByRole('button',{name:'Search',exact:true}).click();await page.getByText('Searching history…',{exact:true}).waitFor();await page.screenshot({path:'ui-preview/history-searching.png'});await page.getByRole('button',{name:'Pause',exact:true}).click();await page.getByText('1 matches · 50 messages checked').waitFor();await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='history_search').length),1);await page.getByRole('button',{name:'Resume search'}).click();await page.getByText('2 matches · 65 messages checked · End of available history').waitFor();assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='history_search'&&x.args.fromTs>0&&x.args.untilTs>x.args.fromTs)));await page.evaluate(()=>{busyByGeneration.add(generation);setTimeout(()=>busyByGeneration.delete(generation),300);});await page.locator('.historyResult').filter({hasText:'Old match outside the timeline'}).getByRole('button',{name:'Show in chat'}).click();await page.locator('#messages').getByText('Old match outside the timeline').waitFor();await page.locator('#messages .highlightMessage[data-mid="9001"]').waitFor();assert.ok(await page.locator('#messages').getByText('Earlier context').count());await page.locator('#closeInfo').click();await page.locator('#jumpBottom').click();await page.locator('#messages').getByText('Product').waitFor();
 await page.locator('#historySearch').click();await page.getByLabel('Date range').selectOption('all');await page.locator('#sideHistoryQuery').fill('Old');await page.locator('#sideHistoryForm').getByRole('button',{name:'Search',exact:true}).click();await page.getByText('<b>Old server hit</b>',{exact:true}).waitFor();assert.equal(await page.locator('.historyResult b').count(),0);
 await page.getByRole('button',{name:'More server results'}).click();await page.getByText('2 server matches · End of server results').waitFor();assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='indexed_history_search'&&x.args.cursor==='25')));
 await page.locator('#closeInfo').click();
 await page.locator('#composeMenuToggle').click();await page.locator('#mentionUser').click();await page.locator('#featureBody').getByRole('button',{name:'Alice',exact:true}).click();assert.ok((await page.locator('#message').inputValue()).includes('@alice'));await page.locator('#message').fill('');
 await page.locator('#roomMenuToggle').click();await page.locator('#sharedItems').click();await page.locator('#sharedContent').getByRole('button',{name:/example.jpg/}).first().waitFor();await page.getByRole('button',{name:'Show all media'}).click();await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='shared_page'&&x.args.objectType==='media'));await page.locator('#sharedContent .sharedThumb').first().waitFor();for(let i=0;i<8;i++){if(await page.getByText('125 shared messages loaded · End of available history').count())break;const previous=await page.locator('#sharedContent .sharedThumb').count();const more=page.locator('#sharedContent').getByRole('button',{name:'Load earlier',exact:true});if(await more.isVisible()){await more.evaluate(e=>e.click());}await page.waitForFunction(n=>document.querySelectorAll('#sharedContent .sharedThumb').length>n||document.querySelector('#sharedContent .pagingStatus')?.textContent.includes('End of available history'),previous);}await page.getByText('125 shared messages loaded · End of available history').waitFor();assert.equal(await page.locator('#sharedContent .sharedThumb').count(),125);await page.getByRole('button',{name:'View history-76.jpg'}).waitFor();await page.getByLabel('Search shared items').fill('history-76.jpg');await page.locator('.sharedFilter').getByLabel('From date',{exact:true}).fill('2025-01-01');await page.locator('.sharedFilter').getByLabel('To date',{exact:true}).fill('2026-12-31');await page.getByRole('button',{name:'Search all',exact:true}).click();await page.getByText('1 shared messages loaded · 125 checked · End of available history').waitFor();assert.equal(await page.locator('#sharedContent .sharedThumb').count(),1);await page.getByRole('button',{name:'View history-76.jpg'}).click({button:'right'});await page.locator('.sharedContext:visible').getByRole('button',{name:'Show in chat'}).click();await page.locator('#messages').getByText('Shared message context').waitFor();await page.locator('#closeInfo').click();await page.locator('#jumpBottom').click();await page.locator('#messages').getByText('Product').waitFor();await page.locator('#roomMenuToggle').click();await page.locator('#sharedItems').click();await page.getByRole('button',{name:'Load map preview'}).click();await page.locator('.mapPreview img').waitFor();assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='map_preview').length),1);await page.getByRole('button',{name:'Open map ↗'}).click();assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='open_message_link'&&x.args.url.includes('mlat=12.34'))));await page.locator('#closeInfo').click();assert.equal(await page.locator('.threadBadge').count(),0);await page.locator('.receipt.read').first().waitFor();await page.locator('.messageLink').filter({hasText:'Product'}).waitFor();assert.equal(await page.locator('.messageLink').filter({hasText:'Product'}).textContent(),'Product');
 await page.locator('#composeMenuToggle').click();await page.locator('#newPoll').click();await page.locator('#featureBody input').first().fill('Choose');await page.locator('#featureBody textarea').fill('One\nTwo');await page.locator('#featureBody').getByRole('button',{name:'Create poll'}).click();await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='create_poll'));await page.locator('#featureDialog').waitFor({state:'hidden'});

 await page.locator('#roomMenuToggle').click();await page.locator('#recentThreads').click();await page.getByRole('button',{name:/Test thread/}).click();await page.locator('#featureBody').getByText('Alice: Message 8').waitFor();await page.locator('#featureBody').getByRole('button',{name:'Load earlier'}).click();await page.locator('#featureBody').getByRole('button',{name:'Load earlier'}).waitFor({state:'hidden'});await page.locator('#featureClose').click();
 const replyTarget=page.locator('.message:not(.system)').nth(3);await replyTarget.evaluate(e=>e.scrollIntoView({block:'center'}));await replyTarget.locator('.bubble').hover();
 const replyBtn=replyTarget.getByRole('button',{name:'Reply'}),replyBox=await replyBtn.boundingBox();assert.ok(replyBox.width>=36);await page.mouse.move(replyBox.x+replyBox.width/2,replyBox.y+replyBox.height/2,{steps:12});await replyBtn.click();
 assert.equal(await page.locator('#composeContext').isVisible(),true);
 await page.locator('#cancelContext').click();
 // Authenticated actor identity and both edit entry points; save reflects the system event.
 await page.evaluate(()=>{accounts.find(a=>a.id==='a').username='login@example.com';renderMessages({force:true});});
 await page.locator('#message').fill('unsent draft');
 const editTarget=page.locator('[data-mid="6"]');await editTarget.evaluate(e=>e.scrollIntoView({block:'center'}));
 await editTarget.locator('.bubble').hover();await editTarget.getByRole('button',{name:'Edit',exact:true}).click();
 await page.locator('#message').fill('new edit');await page.locator('#cancelContext').click();
 assert.equal(await page.locator('#message').inputValue(),'unsent draft');
 await editTarget.locator('.bubble').hover();await editTarget.getByRole('button',{name:'Message options'}).click();
 await page.locator('#featureBody').getByRole('button',{name:'Edit message'}).click();
 assert.equal(await page.locator('#message').inputValue(),'Message 5');
 assert.equal(await page.locator('[data-mid="5"]').getByRole('button',{name:'Edit',exact:true}).count(),0);
 assert.equal(await page.locator('[data-mid="50"]').getByRole('button',{name:'Edit',exact:true}).count(),0);
 await page.locator('#message').fill('changed by edit');await page.evaluate(()=>window.__denyEdit=true);
 await page.getByRole('button',{name:'Save edit'}).click();await page.getByText(/Editing not permitted by server/).waitFor();
 assert.equal(await page.locator('#message').inputValue(),'changed by edit');
 await page.evaluate(()=>window.__denyEdit=false);await page.getByRole('button',{name:'Save edit'}).click();
 await editTarget.getByText('changed by edit').waitFor();await editTarget.getByText(/edited/).waitFor();
 assert.equal(await page.locator('[data-mid="89"]').count(),0);assert.equal(await page.locator('#message').inputValue(),'unsent draft');await page.locator('#message').fill('');
 await page.evaluate(()=>{accounts.find(a=>a.id==='a').username='demo';});
 const deleteTarget=page.locator('[data-mid="4"]');await deleteTarget.hover();await deleteTarget.getByRole('button',{name:'Delete',exact:true}).click();
 await page.locator('#deleteDialog').waitFor();await page.locator('#cancelDelete').click();
 assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='chat_action'&&x.args.action==='delete').length),0);
 await deleteTarget.hover();await deleteTarget.getByRole('button',{name:'Delete',exact:true}).click();
 await page.evaluate(()=>window.__denyDelete=true);await page.locator('#confirmDelete').click();await page.getByText(/Deletion not permitted by server/).waitFor();
 assert.ok(await deleteTarget.getByText('Message 3').count());await page.evaluate(()=>window.__denyDelete=false);await page.locator('#confirmDelete').click();
 await page.locator('#deleteDialog').waitFor({state:'hidden'});await deleteTarget.getByText('Message deleted').waitFor();
 assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='chat_action'&&x.args.action==='delete').length),2);

 for(const [width,height] of [[1280,720],[900,500],[760,480]]){
   await page.setViewportSize({width,height});
   const layout=await page.evaluate(()=>{const c=document.querySelector('#composer').getBoundingClientRect(),a=document.querySelector('.app').getBoundingClientRect(),m=document.querySelector('#messages');return {doc:document.documentElement.scrollHeight,viewport:innerHeight,composer:c.bottom,app:a.bottom,scroll:m.scrollHeight>m.clientHeight,width:document.documentElement.scrollWidth};});
   assert.equal(layout.doc,layout.viewport);assert.ok(layout.composer<=height+1);assert.equal(layout.width,width);assert.ok(layout.scroll);
   assert.ok(await page.evaluate(()=>['toggleSidebar','historySearch','roomMenuToggle','details','composeMenuToggle','emojiToggle','sendButton'].every(id=>{const r=document.getElementById(id).getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1})));
   await assertCentered('#add,#manage,#refresh,#newRoom,#filterToggle,#toggleSidebar,#historySearch,#roomMenuToggle,#details,#composeMenuToggle,#emojiToggle,#sendButton');
   console.log(width,height,layout);if(width===760)await page.screenshot({path:'ui-preview/workspace-compact.png'});

 }
 await page.locator('#jumpBottom').evaluate(e=>{document.querySelector('#messages').scrollTop=document.querySelector('#messages').scrollHeight});
 await page.getByRole('button',{name:'View example.jpg'}).click();
 assert.deepEqual(await page.evaluate(()=>window.__calls.find(x=>x.cmd==='open_image_window').args),{id:'a',fileId:123,name:'example.jpg'});
 assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='original_image').length),0);
 // Real keyboard path: Enter, Shift+Enter and IME confirmation plus composer emoji.
 const input=page.locator('#message');await input.fill('first');await input.press('Shift+Enter');await input.type('second');
 assert.equal(await input.inputValue(),'first\nsecond');
 await input.press('Enter');await page.waitForFunction(()=>window.__calls.filter(x=>x.cmd==='send_message').length===1);
 assert.equal(await input.inputValue(),'');await page.locator('.pendingSend').getByText('Sending…').waitFor();await page.locator('.pendingSend').waitFor({state:'hidden'});await page.waitForFunction(()=>{const p=document.querySelector('#messages');return p.scrollHeight-p.scrollTop-p.clientHeight<=2;});
 assert.equal(await page.evaluate(()=>window.__calls.find(x=>x.cmd==='send_message').args.message),'first\nsecond');
 await input.fill('中文');await input.evaluate(e=>{e.dispatchEvent(new CompositionEvent('compositionstart'));e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing:true}));e.dispatchEvent(new CompositionEvent('compositionend'));});
 assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='send_message').length),1);
 await page.getByRole('button',{name:'Insert emoji'}).click();await page.getByRole('button',{name:'thumbs up 赞'}).click();
 assert.ok((await input.inputValue()).includes('👍'));await page.evaluate(()=>window.__echoSend=true);await page.locator('#sendButton').click();
 await page.waitForFunction(()=>window.__calls.filter(x=>x.cmd==='send_message').length===2);
 await page.waitForFunction(()=>document.querySelector('[data-mid="102"]')&&!document.querySelector('.pendingSend'));
 assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='send_message')[1].args.referenceId.length),64);assert.equal(await page.locator('#sendButton').isDisabled(),true);await page.waitForFunction(()=>!document.querySelector('#sendButton').disabled);
 await page.locator('.pendingSend').waitFor({state:'hidden'});
 await page.locator('.profileAvatar img').first().waitFor();
 assert.ok(await page.locator('#accountHost').textContent());
 await input.evaluate(e=>{const dt=new DataTransfer();dt.setData('text/html','<b>Bold</b><script>bad()</script><i>Italic</i>');e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
 assert.equal(await input.inputValue(),'**Bold***Italic*');await input.fill('');
 await input.evaluate(e=>{const dt=new DataTransfer();dt.setData('text/html','<strong><a href="https://example.org/product?q=long">Product name</a></strong>');e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});assert.equal(await input.inputValue(),'**[Product name](https://example.org/product?q=long)**');await input.fill('');
 await input.evaluate(e=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1kAAAAASUVORK5CYII='),c=>c.charCodeAt(0))],'clipboard.png',{type:'image/png'}));e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
 await page.getByText('clipboard.png',{exact:true}).waitFor();await assertCentered('.removeAttachment');await page.locator('.draftPreview img:not([hidden])').waitFor();
 await page.locator('#messages').evaluate(e=>{const dt=new DataTransfer();dt.items.add(new File(['video'],'sample.mp4',{type:'video/mp4'}));e.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));});
 await page.getByText('sample.mp4',{exact:true}).waitFor();assert.equal(await page.locator('.draftPreview video').count(),1);
 assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='upload_file').length),0);
 await page.locator('#sendButton').click();await page.waitForFunction(()=>window.__calls.filter(x=>x.cmd==='upload_file').length===2);
 await page.locator('#attachmentQueue').waitFor({state:'hidden'});
 // Message tools: full reaction picker, actor detail, server reminder, explicit forwarding and silent send.
 await page.evaluate(()=>{window.__echoSend=false;window.__earlyEcho=null;});
 const toolTarget=page.locator('[data-mid="5"]');
 await toolTarget.getByRole('button',{name:'👍 2',exact:true}).click();
 await page.locator('#featureBody').getByText('Alice',{exact:true}).waitFor();
 await page.locator('#featureClose').click();
 await toolTarget.hover();await toolTarget.getByRole('button',{name:'React',exact:true}).click();
 await page.getByLabel('Search reaction emoji').fill('clap');
 await page.getByRole('button',{name:'React 👏',exact:true}).click();
 await page.locator('#featureDialog').waitFor({state:'hidden'});
 assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='chat_action'&&x.args.action==='react'&&x.args.value==='👏')));
 await toolTarget.hover();await toolTarget.getByRole('button',{name:'Message options',exact:true}).click();
 await page.getByRole('button',{name:'Remind me later…',exact:true}).click();
 await page.getByText('No reminder found or message unavailable.').waitFor();
 await page.getByRole('button',{name:'In 1 hour',exact:true}).click();
 await page.getByRole('button',{name:'Set reminder',exact:true}).click();
 await page.getByText(/Reminder set for/).waitFor();
 await page.getByRole('button',{name:'Remove reminder',exact:true}).click();
 await page.getByText('Reminder removed.',{exact:true}).waitFor();await page.locator('#featureClose').click();
 await toolTarget.hover();await toolTarget.getByRole('button',{name:'Message options',exact:true}).click();
 await page.getByRole('button',{name:'Forward text…',exact:true}).click();
 await page.getByLabel('Forward destination').fill('Test conversation 1');
 await page.getByRole('button',{name:'Test conversation 1',exact:true}).click();
 await page.getByRole('button',{name:'Forward text',exact:true}).click();
 await page.locator('#featureDialog').waitFor({state:'hidden'});
 assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='send_message'&&x.args.id==='a'&&x.args.token==='room1'&&x.args.message==='Message 4')));
 await input.fill('silent test');await page.locator('#composeMenuToggle').click();await page.locator('#silentSend').click();
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='send_message'&&x.args.silent===true&&x.args.message==='silent test'));
 await page.locator('.pendingSend').waitFor({state:'hidden'});
 // Standalone viewer page: no original until zoom; one fetch, wheel and buttons.
 const viewer=await browser.newPage({viewport:{width:900,height:640}});viewer.on('pageerror',e=>errors.push(String(e)));
 await viewer.addInitScript(()=>{window.__calls=[];const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1kAAAAASUVORK5CYII=';window.__TAURI__={core:{invoke:async(cmd,args)=>{window.__calls.push({cmd,args});if(cmd==='viewer_info')return {name:'example.jpg'};if(cmd==='viewer_image')return png;return {};}}};});
 await viewer.goto(require('node:url').pathToFileURL(require('node:path').resolve('src/viewer.html')).href);
 await viewer.getByText('Thumbnail · zoom in for original').waitFor();
 assert.equal(await viewer.evaluate(()=>window.__calls.filter(x=>x.cmd==='viewer_image'&&x.args.original).length),0);
 await viewer.getByRole('button',{name:'Zoom in'}).click();
 await viewer.getByText('Original image · full resolution').waitFor();
 await viewer.getByRole('button',{name:'Zoom in'}).click();
 await viewer.locator('#canvas').hover();await viewer.mouse.wheel(0,-100);
 assert.equal(await viewer.evaluate(()=>window.__calls.filter(x=>x.cmd==='viewer_image'&&x.args.original).length),1);
 assert.equal(await viewer.locator('#close').count(),0);await viewer.keyboard.press('Escape');assert.equal(await viewer.evaluate(()=>window.__calls.filter(x=>x.cmd==='viewer_close').length),1);await viewer.close();
 // Video preview: a 4:3 poster fills its card, with the play glyph centered.
 const previewFixture="data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAKyEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggKc7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAj0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIa1mYh3LnBTucgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QHc1lA4JCwgWC6gUCagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WIa1mYh3LnBTtnyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAxLjAwMDAwMDAwMAAfQ7Z1QPPngQCjxoEAAIDwAwCdASpgAEAAAEcIhYWIhYSIAgICdaoD+AIGwSzT6hw4cOHDhw4ZAP7/TRL//FhX8WFfxYV/8WFf/PzO7cX85gCjloEAfQDRAQAFEKwAGAAYWC/0AAiFKACjloEA+gDRAQAFEKwAGAAYWC/0AAiFKACjloEBdwDRAQAFEKwAGAAYWC/0AAiFKACjloEB9ADRAQAFEKwAGAAYWC/0AAiFKACjloECcQDRAQAFEKwAGAAYWC/0AAiFKACjloEC7gDRAQAFEKwAGAAYWC/0AAiFKACjloEDawDRAQAFEBAUYABhYL/QACIUoAAcU7trkbuPs4EAt4r3gQHxggGj8IED";
 await page.evaluate(videoData=>{
  const card=document.createElement("div");card.id="videoGeometryFixture";card.className="attachmentCard videoAttachment";Object.assign(card.style,{position:"fixed",left:"30px",top:"70px",width:"480px",maxWidth:"480px",zIndex:"20000"});document.body.append(card);
  const canvas=document.createElement("canvas");canvas.width=80;canvas.height=60;const ctx=canvas.getContext("2d");ctx.fillStyle="#446688";ctx.fillRect(0,0,80,60);
  window.__videoFixtureCalls=[];
  window.RSVideo.mount(card,{poster:async()=>canvas.toDataURL(),load:async compatible=>{window.__videoFixtureCalls.push(compatible);return compatible?videoData:"data:video/quicktime;base64,AAAAAA==";}});
 },previewFixture);
 await page.waitForFunction(()=>document.querySelector("#videoGeometryFixture .videoPoster")?.complete&&document.querySelector("#videoGeometryFixture .videoStage")?.style.aspectRatio.startsWith("1.333"));
 const videoGeometry=await page.locator("#videoGeometryFixture").evaluate(card=>{
  const stage=card.querySelector(".videoStage").getBoundingClientRect(),poster=card.querySelector(".videoPoster").getBoundingClientRect(),glyph=card.querySelector(".videoPlayGlyph").getBoundingClientRect(),btn=card.querySelector(".playVideo").getBoundingClientRect();
  return {stageW:stage.width,stageH:stage.height,posterW:poster.width,posterH:poster.height,cardW:card.clientWidth,dx:Math.abs(stage.x+stage.width/2-glyph.x-glyph.width/2),dy:Math.abs(stage.y+stage.height/2-glyph.y-glyph.height/2),btnW:btn.width};
 });
 assert.ok(Math.abs(videoGeometry.stageW-videoGeometry.posterW)<1&&Math.abs(videoGeometry.stageH-videoGeometry.posterH)<1&&Math.abs(videoGeometry.stageW-videoGeometry.btnW)<1,JSON.stringify(videoGeometry));
 assert.ok(videoGeometry.stageW>videoGeometry.cardW*.9&&videoGeometry.dx<3&&videoGeometry.dy<3,JSON.stringify(videoGeometry));
 await page.locator("#videoGeometryFixture").screenshot({path:"ui-preview/video-preview.png"});
 await page.locator("#videoGeometryFixture").getByRole("button",{name:"Play video",exact:true}).click();
 await page.waitForFunction(()=>{const v=document.querySelector("#videoGeometryFixture video");return v&&v.readyState>=2&&v.videoWidth===96;});
 assert.deepEqual(await page.evaluate(()=>window.__videoFixtureCalls),[false,true]);
 const geometryCard=page.locator("#videoGeometryFixture");
 assert.equal(await geometryCard.locator("video").evaluate(v=>v.controls),false);
 const stage=geometryCard.locator(".videoStage");
 await stage.hover();
 await geometryCard.locator(".videoControlBar").waitFor({state:"visible"});
 assert.equal(await geometryCard.getByRole("slider",{name:"Playback position"}).isEnabled(),true);
 await geometryCard.getByRole("combobox",{name:"Playback speed"}).selectOption("1.5");
 assert.equal(await geometryCard.locator("video").evaluate(v=>v.playbackRate),1.5);
 await geometryCard.getByRole("button",{name:"Mute",exact:true}).click();
 assert.equal(await geometryCard.locator("video").evaluate(v=>v.muted),true);
 await geometryCard.getByRole("button",{name:"Unmute",exact:true}).click();
 await geometryCard.getByRole("button",{name:"Video options"}).click();
 await geometryCard.getByRole("button",{name:"Compatible playback (optional codec)"}).waitFor();
 await geometryCard.getByRole("button",{name:"Video options"}).click();
 await geometryCard.screenshot({path:"ui-preview/video-controls.png"});

 await page.evaluate(()=>{window.RSVideo.stop();document.querySelector("#videoGeometryFixture").remove();});
 // A real local HTTP server provides original media via Range. The frontend
 // must retain only a ticket and revoke it when the player is removed.
 const http=require("node:http");
 const bytes=Buffer.from(previewFixture.split(",")[1],"base64");
 const requests=[];
 const mediaServer=http.createServer((req,res)=>{
  requests.push({url:req.url,range:req.headers.range});
  const good=req.url.endsWith("a".repeat(32));
  const payload=good?bytes:Buffer.from("invalid media");
  const match=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||"");
  const start=match?Number(match[1]):0,end=match&&match[2]?Math.min(Number(match[2]),payload.length-1):payload.length-1;
  if(start>=payload.length){res.writeHead(416,{"Content-Range":"bytes */"+payload.length});res.end();return;}
  const headers={"Content-Type":good?"video/webm":"video/quicktime","Accept-Ranges":"bytes","Content-Length":end-start+1,"Cache-Control":"no-store"};
  if(match)headers["Content-Range"]="bytes "+start+"-"+end+"/"+payload.length;
  res.writeHead(match?206:200,headers);res.end(req.method==="HEAD"?undefined:payload.subarray(start,end+1));
 });
 await new Promise(r=>mediaServer.listen(0,"127.0.0.1",r));
 try{
  const origin="http://127.0.0.1:"+mediaServer.address().port;
  const token="a".repeat(32),streamUrl=origin+"/media/"+token;
  await page.evaluate(({token,streamUrl})=>{
   const card=document.createElement("div");card.id="streamFixture";card.className="attachmentCard videoAttachment";Object.assign(card.style,{position:"fixed",left:"30px",top:"70px",width:"480px",zIndex:"20000"});document.body.append(card);
   window.__streamReleases=[];window.__streamLoads=[];
   window.RSVideo.mount(card,{load:async compatible=>{window.__streamLoads.push(compatible);return {url:streamUrl,token};},release:t=>window.__streamReleases.push(t)});
  },{token,streamUrl});
  await page.locator("#streamFixture").getByRole("button",{name:"Play video",exact:true}).click();
  await page.waitForFunction(()=>{const v=document.querySelector("#streamFixture video");return v&&v.readyState>=2;});
  assert.equal(await page.locator("#streamFixture video").evaluate(v=>v.src),streamUrl);
  assert.deepEqual(await page.evaluate(()=>window.__streamLoads),[false]);
  assert.ok(requests.some(r=>r.url.endsWith(token)&&r.range?.startsWith("bytes=")));
  await page.evaluate(()=>{window.RSVideo.stop();document.querySelector("#streamFixture").remove();});
  assert.deepEqual(await page.evaluate(()=>window.__streamReleases),[token]);
  // An invalid stream must fall back once, only the compatible path returns base64.
  const videoViewer=await browser.newPage({viewport:{width:900,height:640}});
  videoViewer.on('pageerror',e=>errors.push(String(e)));
  await videoViewer.addInitScript(origin=>{
   const token="b".repeat(32);
   window.__calls=[];window.__TAURI__={core:{invoke:async(cmd,args)=>{
    window.__calls.push({cmd,args});
    if(cmd==='viewer_info')return {name:'portrait.MOV',video:true};
    if(cmd==='viewer_video_stream')return {url:origin+"/media/"+token,token};
    if(cmd==='viewer_video')throw 'Local FFmpeg unavailable';
    return {};
   }}};
  },origin);
  await videoViewer.goto(require('node:url').pathToFileURL(require('node:path').resolve('src/video-viewer.html')).href);
  await videoViewer.getByText('Local FFmpeg unavailable').waitFor();
  assert.equal(await videoViewer.evaluate(()=>window.__calls.filter(x=>x.cmd==='viewer_video_stream').length),1);
  assert.deepEqual(await videoViewer.evaluate(()=>window.__calls.filter(x=>x.cmd==='viewer_video').map(x=>x.args)),[{compatible:true}]);
  assert.equal(await videoViewer.evaluate(()=>window.__calls.filter(x=>x.cmd==='release_video_stream').length),1);
  await videoViewer.getByRole('button',{name:'Video options'}).click();
  await videoViewer.getByRole('button',{name:'Save and open in system player'}).click();
  assert.ok(await videoViewer.evaluate(()=>window.__calls.some(x=>x.cmd==='viewer_system_video')));
  await videoViewer.getByRole('button',{name:'Open original in Nextcloud ↗'}).click();
  assert.ok(await videoViewer.evaluate(()=>window.__calls.some(x=>x.cmd==='viewer_file')));
  await videoViewer.close();
 }finally{mediaServer.closeAllConnections();await new Promise(r=>mediaServer.close(r));}
 page.on('dialog',dialog=>dialog.accept());
 await page.locator('#fullTalk').click();
 await page.getByRole('button',{name:/second ·/}).click();
 await page.locator('#fullTalk').click();
 assert.deepEqual(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='open_workspace').map(x=>x.args.id)),['a','b']);
 // Calendar is scoped to the second account; read-only calendar, creation and conflict handling.
 await page.locator('#calendarNav').click();
 await assertCentered('#calClose,#calPrev,#calNext');
 await page.locator('#calAgenda').getByRole('button',{name:/Test calendar event/}).waitFor();
 assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='calendar_list'&&x.args.id==='b')));
 assert.equal(await page.locator('#calChoice').inputValue(),'all');
 await page.locator('#calAgenda').getByRole('button',{name:/External event/}).waitFor();
 await page.locator('#calAgenda').getByRole('button',{name:/Dated task/}).waitFor();
 assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='calendar_events'&&x.args.id==='b'&&x.args.component==='VTODO')));
 await page.locator('#calZone').selectOption('Asia/Shanghai');
 const calBounds=await page.locator('#calendarDialog').evaluate(el=>{const a=el.getBoundingClientRect(),left=el.querySelector('.calToolbar').getBoundingClientRect(),right=el.querySelector('.calLayout').getBoundingClientRect();return {top:a.top,bottom:a.bottom,left:left.right,right:right.left};});assert.equal(calBounds.top,0);assert.equal(calBounds.bottom,page.viewportSize().height);assert.ok(Math.abs(calBounds.left-calBounds.right)<1);
 await page.locator('#calendarDialog').screenshot({path:'ui-preview/calendar-month.png'});
 // Regression: native WebKit selects used to collapse, long account ports wrapped,
 // and Today shared a flex row with month navigation. Exercise minimum width and themes.
 const originalPlatform=await page.locator('html').getAttribute('data-platform');
 const originalTheme=await page.locator('html').getAttribute('data-theme');
 const originalViewport=page.viewportSize();
 await page.locator('html').evaluate(el=>el.dataset.platform='mac');
 for(const [width,height,theme] of [[1120,720,'light'],[760,480,'dark']]){
   await page.setViewportSize({width,height});
   await page.locator('html').evaluate((el,t)=>el.dataset.theme=t,theme);
   const layout=await page.locator('#calendarDialog').evaluate(el=>{
     const rect=s=>{const r=el.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height};};
     const account=el.querySelector('#calAccount'), month=el.querySelector('#calMonth');
     return {account:rect('#calAccount'),accountLine:parseFloat(getComputedStyle(account).lineHeight)||16,
       choice:rect('#calChoice'),zone:rect('#calZone'),prev:rect('#calPrev'),month:rect('#calMonth'),next:rect('#calNext'),
       today:rect('#calToday'),refresh:rect('#calRefresh'),create:rect('#calNew'),sidebar:rect('.calToolbar'),
       appearance:getComputedStyle(el.querySelector('#calChoice')).appearance,monthWhiteSpace:getComputedStyle(month).whiteSpace};
   });
   assert.ok(layout.account.h<=layout.accountLine+2,JSON.stringify(layout));
   assert.ok(layout.choice.h>=36&&layout.zone.h>=36&&layout.appearance==='none',JSON.stringify(layout));
   assert.ok(layout.prev.right<=layout.month.x&&layout.month.right<=layout.next.x&&layout.monthWhiteSpace==='nowrap',JSON.stringify(layout));
   assert.ok(layout.today.y>=layout.next.bottom&&layout.today.y===layout.refresh.y&&Math.abs(layout.today.w-layout.refresh.w)<=1,JSON.stringify(layout));
   assert.ok(layout.create.right<layout.sidebar.right);
   await page.locator('#calendarDialog').screenshot({path:'ui-preview/calendar-mac-'+theme+'.png'});
 }
 await page.setViewportSize(originalViewport);
 await page.locator('html').evaluate((el,{platform,theme})=>{el.dataset.platform=platform;el.dataset.theme=theme;},{platform:originalPlatform,theme:originalTheme});

 await page.locator('#calAgenda').getByRole('button',{name:/Test calendar event/}).click();
 await page.getByText('Event notes',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Edit event',exact:true}).click();
 await page.getByLabel('Title',{exact:true}).fill('Edited event');
 await page.evaluate(()=>window.__calendarConflict=true);
 await page.getByRole('button',{name:'Save changes',exact:true}).click();
 await page.getByText(/CalDAV HTTP 412/).waitFor();
 assert.equal(await page.getByLabel('Title',{exact:true}).inputValue(),'Edited event');
 await page.evaluate(()=>window.__calendarConflict=false);
 await page.locator('#calDetail').getByRole('button',{name:'Cancel',exact:true}).click();
 await page.getByRole('button',{name:'New event',exact:true}).click();
 await page.getByLabel('Title',{exact:true}).fill('Zoned smoke');
 assert.equal(await page.getByLabel('Event time zone',{exact:false}).inputValue(),'Asia/Shanghai');
 await page.getByLabel('Event time zone',{exact:false}).selectOption('America/New_York');
 await page.getByLabel('Starts',{exact:true}).fill('2026-12-23T09:00');
 await page.getByLabel('Ends',{exact:true}).fill('2026-12-23T10:00');
 await page.getByRole('button',{name:'Create event',exact:true}).click();
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='calendar_save'&&x.args.draft?.title==='Zoned smoke'&&x.args.draft.timezone==='America/New_York'&&x.args.draft.start==='2026-12-23T09:00'));
 await page.locator('#calAgenda').getByRole('button',{name:/Test calendar event/}).waitFor();
 await page.getByRole('button',{name:'New event',exact:true}).click();
 await page.getByLabel('Title',{exact:true}).fill('Calendar smoke');
 await page.getByLabel('All day',{exact:true}).check();
 await page.getByRole('button',{name:'Create event',exact:true}).click();
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='calendar_save'&&x.args.action==='create'&&x.args.id==='b'&&x.args.draft.title==='Calendar smoke'&&x.args.draft.allDay));
 await page.locator('#calAgenda').getByRole('button',{name:/Test calendar event/}).waitFor();
 await page.locator('#calChoice').selectOption({label:'Shared read-only (read-only)'});
 await page.locator('#calAgenda').getByRole('button',{name:/External event/}).waitFor();
 assert.equal(await page.locator('#calNew').isDisabled(),true);
 await page.locator('#calAgenda').getByRole('button',{name:/External event/}).click();
 assert.equal(await page.getByRole('button',{name:'Edit event',exact:true}).count(),0);
 await page.getByRole('button',{name:'Close calendar'}).click();
 assert.equal(await page.locator('#calendarDialog').isVisible(),false);
 await page.locator('#workspaceSettings').click();
 // Settings V2 exposes each group through its navigation, not hidden controls.
 const settingsPage=async key=>{const tab=page.locator(`[data-settings-page="${key}"]`);await tab.click();assert.equal(await tab.getAttribute('aria-pressed'),'true');await page.locator(`[data-settings-panel="${key}"]`).waitFor({state:'visible'});};
 await settingsPage('about');
 await page.waitForFunction(expected=>document.getElementById('settingsVersion').textContent===expected,version);
 await settingsPage('desktop');
 await page.locator('#launchAtLogin').check();await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='set_autostart'&&x.args.enabled));await page.locator('#launchAtLogin').uncheck();await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='set_autostart'&&!x.args.enabled));
 await settingsPage('diagnostics');
 await page.waitForFunction(()=>document.getElementById('diagServer').textContent==='Connected');
 assert.equal(await page.locator('#diagPush,#diagPushDetail').count(),0);
 assert.equal(await page.locator('#diagPush,#diagPushDetail').count(),0);assert.match(await page.locator('#diagServerDetail').innerText(),/42 ms/);
 await page.locator('#copyConnectivity').click();await page.waitForFunction(()=>document.getElementById('connectivityCopyStatus').textContent.length>0);
 if(await page.locator('#connectivityCopyFallback').isVisible()){const text=await page.locator('#connectivityCopyFallback').inputValue();assert.match(text,/42 ms/);assert.doesNotMatch(text,/example\.invalid|9443|\bsecond\b/);}
 await page.screenshot({path:'ui-preview/diagnostics-light.png'});
 await page.evaluate(()=>window.__diagnosticDown=true);
 await page.locator('#connectivityRefresh').click();
 await page.waitForFunction(()=>document.getElementById('diagServer').textContent==='Unavailable');
 assert.equal(await page.locator('#diagPush,#diagPushDetail').count(),0);
 await page.evaluate(()=>window.__diagnosticDown=false);
 await page.getByText('Local performance diagnostics',{exact:true}).click();
 await page.getByRole('button',{name:'Refresh diagnostics'}).click();
 const report=JSON.parse(await page.getByLabel('Performance diagnostics').inputValue());
 assert.ok(report.timings.get_messages.samples>0);
 assert.ok(report.media.estimatedBytes<=24*1024*1024);
 assert.ok(!JSON.stringify(report).includes('example.invalid'));
 await settingsPage('notifications');
 await page.locator('#testNotification').click();await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='test_notification'));
 assert.equal(await page.locator('#checkUpdate, #settingsInstallUpdate, #openReleases, #updateBanner').count(),0);
 assert.equal(await page.evaluate(()=>window.__calls.some(c=>['check_update','install_update','open_releases'].includes(c.cmd))),false);
 await settingsPage('desktop');
 await page.locator('#quitTalk').click();
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='quit_talk'));
 // New WebView document: no warm search state or thumbnail LRU. Keep mock IPC fixture.
 await page.setViewportSize({width:1280,height:720});
 await page.evaluate(()=>localStorage.clear());
 await page.reload();
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='ui_ready'));
 await page.locator('#rooms').getByRole('button',{name:/Test conversation 0/}).first().click();
 await page.locator('.message').first().waitFor();
 assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='indexed_history_search').length),0);
 await page.locator('#historySearch').click();
 await page.getByLabel('Date range').selectOption('all');
 await page.locator('#sideHistoryQuery').fill('Old');
 await page.locator('#sideHistoryForm').getByRole('button',{name:'Search',exact:true}).click();
 await page.getByText('<b>Old server hit</b>',{exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='indexed_history_search'&&x.args.search==='Old')));
 await page.locator('.historyResult').getByRole('button',{name:'Show in chat'}).first().click();
 await page.locator('#messages .highlightMessage[data-mid="9001"]').waitFor();
 await page.locator('#closeInfo').click();
 await page.locator('#jumpBottom').click();
 await page.locator('#messages').getByText('Product').waitFor();
 await page.locator('#roomMenuToggle').click();await page.locator('#sharedItems').click();
 await page.getByRole('button',{name:'Show all media'}).click();
 await page.locator('#sharedContent .sharedThumb').first().waitFor();
 await page.getByLabel('Search shared items').fill('history-76.jpg');
 await page.getByRole('button',{name:'Search all',exact:true}).click();
 await page.getByRole('button',{name:'View history-76.jpg'}).waitFor();
 await page.getByRole('button',{name:'View history-76.jpg'}).click({button:'right'});
 await page.locator('.sharedContext:visible').getByRole('button',{name:'Show in chat'}).click();
 await page.locator('#messages').getByText('Shared message context').waitFor();
 assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='message_context')));
 assert.equal(await page.evaluate(()=>window.__calls.some(c=>['check_update','install_update','open_releases'].includes(c.cmd))),false);
 // New WebView: mock the Windows-only frame API; verify button dispatch without claiming native OS behavior.
 await page.addInitScript(()=>{
   Object.defineProperty(navigator,'userAgentData',{value:{platform:'Windows'},configurable:true});
   const attach=tauri=>{let max=false;const log=[];window.__windowCalls=log;tauri.window={getCurrentWindow:()=>({isMaximized:async()=>max,minimize:async()=>log.push('minimize'),toggleMaximize:async()=>{max=!max;log.push('maximize');},close:async()=>log.push('close'),startResizeDragging:async d=>log.push(d)})};return tauri;};
   if(window.__TAURI__?.core)attach(window.__TAURI__);else{let value;Object.defineProperty(window,'__TAURI__',{configurable:true,get:()=>value,set:v=>{value=attach(v);}});}
 });
 await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.customFrame==='true');
 const controls=page.locator('.mainWindowSlot');await controls.getByRole('button',{name:'Minimize'}).click();await controls.getByRole('button',{name:'Maximize'}).click();await controls.getByRole('button',{name:'Restore window'}).click();await controls.getByRole('button',{name:'Close window'}).click();
 await page.waitForFunction(()=>window.__windowCalls.length===4);assert.deepEqual(await page.evaluate(()=>window.__windowCalls),['minimize','maximize','maximize','close']);
 await page.mouse.click(1,200);await page.waitForFunction(()=>window.__windowCalls.includes('West'));
 await page.screenshot({path:'ui-preview/windows-frame.png'});
 assert.deepEqual(errors,[]); await browser.close();console.log('UI smoke passed');
})().catch(e=>{console.error(e);process.exit(1)});


