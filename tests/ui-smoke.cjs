const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{
   const messages=Array.from({length:50},(_,i)=>({id:i+1,actorType:'users',actorId:i%2?'demo':'alice',actorDisplayName:i%2?'Demo':'Alice',threadId:i+1,isThread:false,message:i===49?'{file}':i===48?'**[Product](https://example.org/path?q=1)**':'Message '+i,timestamp:1766000000+i*120,messageParameters:i===49?{file:{type:'file',id:'123',name:'example.jpg'}}:{}}));
   messages[4].reactions={'👍':2};messages[4].reactionsSelf=[];
   const reactionParent={...messages[0],reactions:{'😂':1},reactionsSelf:['😂']};
   messages.push({id:51,messageType:'system',systemMessage:'reaction',message:'😂',timestamp:1766006000,parent:reactionParent},
     {id:52,messageType:'system',systemMessage:'reaction_deleted',message:'Reaction deleted',timestamp:1766006001,parent:{id:51}},
     {id:53,messageType:'system',systemMessage:'reaction_revoked',message:'Reaction revoked',timestamp:1766006002,parent:{id:51}},
     {id:54,messageType:'comment',actorType:'users',actorId:'alice',actorDisplayName:'Alice',message:'😂',timestamp:1766006003});
   window.__reactionDelta=[];
   const rooms=Array.from({length:25},(_,i)=>({token:'room'+i,displayName:'Test conversation '+i,lastActivity:1766000000-i*100,unreadMessages:i%3,isFavorite:i===0,lastCommonReadMessage:50,lastMessage:messages[49]}));
   window.__calls=[];const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1kAAAAASUVORK5CYII=';window.__TAURI__={core:{invoke:async(cmd,args)=>{window.__calls.push({cmd,args}); if(cmd==='app_version')return '1.8.2';if(cmd==='accounts')return [{id:'a',username:'demo',server:'https://example.invalid:8443/'},{id:'b',username:'second',server:'https://example.invalid:8443/'}];if(cmd==='list_rooms')return rooms;if(cmd==='get_messages')return {items:[...messages,...window.__reactionDelta,...(window.__earlyEcho?[window.__earlyEcho]:[])],next:null};if(cmd==='messages_since')return [...window.__reactionDelta.filter(m=>m.id>args.after),...(window.__earlyEcho?[window.__earlyEcho]:[])];if(cmd==='chat_action'&&args.action==='delete'){if(window.__denyDelete)throw Error('Nextcloud returned HTTP 403');const i=messages.findIndex(m=>m.id===args.messageId);if(i>=0)messages[i]={id:args.messageId,timestamp:messages[i].timestamp,messageType:'comment_deleted',message:'Message deleted'};return {id:90,systemMessage:'message_deleted',messageType:'system',parent:{id:args.messageId}};}if(cmd==='reaction_details')return [{actorDisplayName:'Alice',actorId:'alice'}];if(cmd==='message_reminder'){if(args.action==='set')window.__reminder=args.timestamp;if(args.action==='remove')window.__reminder=null;if(args.action==='get'&&!window.__reminder)throw Error('HTTP 404');return {timestamp:window.__reminder};}if(cmd==='calendar_list'){return [{href:'/remote.php/dav/calendars/'+args.id+'/personal/',name:'Personal '+args.id,writable:true,components:['VEVENT','VTODO']},{href:'/remote.php/dav/calendars/'+args.id+'/shared/',name:'Shared read-only',writable:false,components:['VEVENT']}];}if(cmd==='calendar_events'){const today=new Date();const date=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');return {events:args.component==='VTODO'?[{title:'Dated task',start:date,allDay:true,editable:false,kind:'VTODO'}]:args.calendar.endsWith('/shared/')?[{title:'External event',start:date,allDay:true,editable:false}]:[{title:'Test calendar event',start:date+'T09:00:00',end:date+'T10:00:00',href:args.calendar+'sample.ics',etag:'"abc"',editable:true,description:'Event notes',reminder:15}],skipped:0};}if(cmd==='calendar_save'){if(window.__calendarConflict)throw Error('CalDAV HTTP 412 — event changed on server; refresh first');return null;}if(cmd==='history_search'){await new Promise(r=>setTimeout(r,1500));return args.before===null?{matches:[messages[0]],scanned:50,next:9002}:{matches:[{...messages[0],id:9001,timestamp:1775001600,message:'Old match outside the timeline'}],scanned:15,next:null};}if(cmd==='thread_list')return [{thread:{id:9,roomToken:args.token,title:'Test thread',numReplies:2},first:messages[8]}];if(cmd==='thread_messages')return args.before===null?{items:[{...messages[8],threadId:9}],next:9}:{items:[],next:null};if(cmd==='message_context')return {items:[{...messages[0],id:args.messageId-1,timestamp:1775001400,message:'Earlier context'},{...messages[0],id:args.messageId,timestamp:1775001600,message:args.messageId===9001?'Old match outside the timeline':'Shared message context'},{...messages[0],id:args.messageId+1,timestamp:1775001800,message:'Later context'}],next:null};if(cmd==='mention_candidates')return [{id:'alice',label:'Alice'}];if(cmd==='shared_items')return {file:[messages[49]],media:[messages[49]],location:[{...messages[0],id:77,message:'{object}',messageParameters:{object:{type:'geo-location',latitude:'12.34',longitude:'56.78',name:'Test location'}}}]};if(cmd==='map_preview')return {image:png,x:50,y:50};if(cmd==='shared_page'){const high=args.before===null?200:args.before-1;const low=Math.max(76,high-24);if(high<76)return {items:[],next:null};const items=Array.from({length:high-low+1},(_,i)=>{const id=high-i;return {...messages[49],id,messageParameters:{file:{type:'file',id:String(id+1000),name:'history-'+id+'.jpg'}}};});return {items,next:low};}if(cmd==='create_poll')return {id:3};if(cmd==='server_capabilities')return {capabilities:{spreed:{features:['reactions','edit-messages','delete-messages','talk-polls','rich-object-list-media','chat-read-status','threads','chat-get-context','chat-reference-id','rich-object-delete','silent-send','remind-me-later']}}};if(cmd==='image_data'){if(args.kind==='preview')await new Promise(r=>setTimeout(r,300));return png;}if(cmd==='original_image')return png;if(cmd==='send_message'){const m={id:100+window.__calls.filter(x=>x.cmd==='send_message').length,actorType:'users',actorId:'demo',actorDisplayName:'Demo',message:args.message,referenceId:args.referenceId,silent:args.silent,timestamp:1766010000};if(window.__echoSend){window.__earlyEcho=m;setTimeout(()=>void refreshMessages({force:true}),100);await new Promise(r=>setTimeout(r,2200));}else await new Promise(r=>setTimeout(r,650));return m;}if(cmd==='desktop_state')return {callsEnabled:true,trayEnabled:true,trayAvailable:true,calls:window.__mockCalls||[],messageNotifications:true,unreadCount:2};if(cmd==='dismiss_call'){window.__mockCalls=(window.__mockCalls||[]).filter(c=>c.id!==args.id||c.token!==args.token);return {}}if(cmd==='check_update')return {status:'unconfigured',message:'Signed update not configured'};if(cmd==='participants')return [{displayName:'Demo'},{displayName:'Alice'}];return {};}}};
 });
 await page.goto(require('node:url').pathToFileURL(require('node:path').resolve('src/index.html')).href);
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='ui_ready'));
 await page.locator('#messages .homePanel').waitFor();await page.locator('#rooms').getByRole('button',{name:/Test conversation 0/}).first().click();
 await page.locator('.message').first().waitFor();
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
 await page.screenshot({path:'ui-preview/workspace-light.png'});
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.screenshot({path:'ui-preview/workspace-dark.png'});await page.evaluate(()=>document.documentElement.dataset.theme='light');

 const atBottom=()=>page.evaluate(()=>{const p=document.querySelector('#messages');return p.scrollHeight-p.scrollTop-p.clientHeight<=2;});
 await page.waitForFunction(()=>{const p=document.querySelector('#messages');return p.scrollHeight-p.scrollTop-p.clientHeight<=2;});
 await page.locator('#messages .message').first().evaluate(e=>{e.style.minHeight='500px';});await page.waitForFunction(()=>{const p=document.querySelector('#messages');return p.scrollHeight-p.scrollTop-p.clientHeight<=2;});assert.ok(await atBottom());await page.locator('#messages .message').first().evaluate(e=>{e.style.minHeight='';});
 await page.locator('#messages').hover();await page.mouse.wheel(0,-650);await page.waitForFunction(()=>document.querySelector('#messages').scrollHeight-document.querySelector('#messages').scrollTop-document.querySelector('#messages').clientHeight>100);
 await page.locator('#messages .message').last().evaluate(e=>{e.style.minHeight='200px';});await page.waitForTimeout(100);assert.equal(await atBottom(),false);await page.locator('#messages .message').last().evaluate(e=>{e.style.minHeight='';});await page.locator('#jumpBottom').click();
 await page.getByRole('button',{name:'Conversation details'}).click();
 await page.getByRole('button',{name:'Members',exact:true}).click();await page.locator('#members').getByText('Alice',{exact:true}).waitFor();
 await page.locator('#closeInfo').click();
 await page.locator('#historySearch').click();await page.locator('#sideHistoryQuery').fill('Message');await page.getByRole('button',{name:'Choose from date'}).click();await page.getByLabel('Calendar year').selectOption('2026');await page.getByLabel('Calendar month').selectOption('3');await page.screenshot({path:'ui-preview/history-calendar.png'});await page.getByRole('button',{name:'2026-04-01',exact:true}).click();assert.equal(await page.getByLabel('From date',{exact:true}).inputValue(),'2026-04-01');await page.getByLabel('Date range').selectOption('all');assert.equal(await page.getByLabel('From date',{exact:true}).inputValue(),'');await page.getByLabel('From date',{exact:true}).fill('2025-01-01');await page.getByLabel('To date',{exact:true}).fill('2026-12-31');await page.locator('#sideHistoryForm').getByRole('button',{name:'Search',exact:true}).click();await page.getByText('Searching history…',{exact:true}).waitFor();await page.screenshot({path:'ui-preview/history-searching.png'});await page.getByRole('button',{name:'Pause',exact:true}).click();await page.getByText('1 matches · 50 messages checked').waitFor();await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='history_search').length),1);await page.getByRole('button',{name:'Resume search'}).click();await page.getByText('2 matches · 65 messages checked · End of available history').waitFor();assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='history_search'&&x.args.fromTs>0&&x.args.untilTs>x.args.fromTs)));await page.evaluate(()=>{busyByGeneration.add(generation);setTimeout(()=>busyByGeneration.delete(generation),300);});await page.locator('.historyResult').filter({hasText:'Old match outside the timeline'}).getByRole('button',{name:'Show in chat'}).click();await page.locator('#messages').getByText('Old match outside the timeline').waitFor();await page.locator('#messages .highlightMessage[data-mid="9001"]').waitFor();assert.ok(await page.locator('#messages').getByText('Earlier context').count());await page.locator('#closeInfo').click();await page.locator('#jumpBottom').click();await page.locator('#messages').getByText('Product').waitFor();
 await page.locator('#composeMenuToggle').click();await page.locator('#mentionUser').click();await page.locator('#featureBody').getByRole('button',{name:'Alice',exact:true}).click();assert.ok((await page.locator('#message').inputValue()).includes('@alice'));await page.locator('#message').fill('');
 await page.locator('#roomMenuToggle').click();await page.locator('#sharedItems').click();await page.locator('#sharedContent').getByRole('button',{name:/example.jpg/}).first().waitFor();await page.getByRole('button',{name:'Show all media'}).click();await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='shared_page'&&x.args.objectType==='media'));await page.locator('#sharedContent .sharedThumb').first().waitFor();for(let i=0;i<8;i++){if(await page.getByText('125 shared messages loaded · End of available history').count())break;const previous=await page.locator('#sharedContent .sharedThumb').count();const more=page.locator('#sharedContent').getByRole('button',{name:'Load earlier',exact:true});if(await more.isVisible()){await more.evaluate(e=>e.click());}await page.waitForFunction(n=>document.querySelectorAll('#sharedContent .sharedThumb').length>n||document.querySelector('#sharedContent .pagingStatus')?.textContent.includes('End of available history'),previous);}await page.getByText('125 shared messages loaded · End of available history').waitFor();assert.equal(await page.locator('#sharedContent .sharedThumb').count(),125);await page.getByRole('button',{name:'View history-76.jpg'}).waitFor();await page.getByLabel('Search shared items').fill('history-76.jpg');await page.locator('.sharedFilter').getByLabel('From date',{exact:true}).fill('2025-01-01');await page.locator('.sharedFilter').getByLabel('To date',{exact:true}).fill('2026-12-31');await page.getByRole('button',{name:'Search all',exact:true}).click();await page.getByText('1 shared messages loaded · 125 checked · End of available history').waitFor();assert.equal(await page.locator('#sharedContent .sharedThumb').count(),1);await page.getByRole('button',{name:'View history-76.jpg'}).click({button:'right'});await page.locator('.sharedContext:visible').getByRole('button',{name:'Show in chat'}).click();await page.locator('#messages').getByText('Shared message context').waitFor();await page.locator('#closeInfo').click();await page.locator('#jumpBottom').click();await page.locator('#messages').getByText('Product').waitFor();await page.locator('#roomMenuToggle').click();await page.locator('#sharedItems').click();await page.getByRole('button',{name:'Load map preview'}).click();await page.locator('.mapPreview img').waitFor();assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='map_preview').length),1);await page.getByRole('button',{name:'Open map ↗'}).click();assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='open_message_link'&&x.args.url.includes('mlat=12.34'))));await page.locator('#closeInfo').click();assert.equal(await page.locator('.threadBadge').count(),0);await page.locator('.receipt.read').first().waitFor();await page.locator('.messageLink').filter({hasText:'Product'}).waitFor();assert.equal(await page.locator('.messageLink').filter({hasText:'Product'}).textContent(),'Product');
 await page.locator('#composeMenuToggle').click();await page.locator('#newPoll').click();await page.locator('#featureBody input').first().fill('Choose');await page.locator('#featureBody textarea').fill('One\nTwo');await page.locator('#featureBody').getByRole('button',{name:'Create poll'}).click();await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='create_poll'));await page.locator('#featureDialog').waitFor({state:'hidden'});

 await page.locator('#roomMenuToggle').click();await page.locator('#recentThreads').click();await page.getByRole('button',{name:/Test thread/}).click();await page.locator('#featureBody').getByText('Alice: Message 8').waitFor();await page.locator('#featureBody').getByRole('button',{name:'Load earlier'}).click();await page.locator('#featureBody').getByRole('button',{name:'Load earlier'}).waitFor({state:'hidden'});await page.locator('#featureClose').click();
 const replyTarget=page.locator('.message:not(.system)').nth(3);await replyTarget.evaluate(e=>e.scrollIntoView({block:'center'}));await replyTarget.locator('.bubble').hover();
 const replyBtn=replyTarget.getByRole('button',{name:'Reply'}),replyBox=await replyBtn.boundingBox();assert.ok(replyBox.width>=36);await page.mouse.move(replyBox.x+replyBox.width/2,replyBox.y+replyBox.height/2,{steps:12});await replyBtn.click();
 assert.equal(await page.locator('#composeContext').isVisible(),true);
 await page.locator('#cancelContext').click();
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
 await page.getByText('clipboard.png',{exact:true}).waitFor();await page.locator('.draftPreview img:not([hidden])').waitFor();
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
 page.on('dialog',dialog=>dialog.accept());
 await page.locator('#fullTalk').click();
 await page.getByRole('button',{name:/second ·/}).click();
 await page.locator('#fullTalk').click();
 assert.deepEqual(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='open_workspace').map(x=>x.args.id)),['a','b']);
 // Calendar is scoped to the second account; read-only calendar, creation and conflict handling.
 await page.locator('#calendarNav').click();
 await page.locator('#calAgenda').getByRole('button',{name:/Test calendar event/}).waitFor();
 assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='calendar_list'&&x.args.id==='b')));
 assert.equal(await page.locator('#calChoice').inputValue(),'all');
 await page.locator('#calAgenda').getByRole('button',{name:/External event/}).waitFor();
 await page.locator('#calAgenda').getByRole('button',{name:/Dated task/}).waitFor();
 assert.ok(await page.evaluate(()=>window.__calls.some(x=>x.cmd==='calendar_events'&&x.args.id==='b'&&x.args.component==='VTODO')));
 await page.locator('#calZone').selectOption('Asia/Shanghai');
 await page.locator('#calendarDialog').screenshot({path:'ui-preview/calendar-month.png'});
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
 await page.waitForFunction(()=>document.getElementById('settingsVersion').textContent==='1.8.2');
 await page.locator('#testNotification').click();await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='test_notification'));
 await page.locator('#checkUpdate').click();
 await page.waitForFunction(()=>document.getElementById('updateStatus').textContent==='Signed update not configured');
 assert.equal(await page.locator('#manualUpdateHelp').isVisible(),true);
 assert.equal(await page.locator('#settingsInstallUpdate').isVisible(),false);
 await page.locator('#quitTalk').click();
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='quit_talk'));
 assert.deepEqual(errors,[]); await browser.close();console.log('UI smoke passed');
})().catch(e=>{console.error(e);process.exit(1)});
