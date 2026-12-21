const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{
   const messages=Array.from({length:50},(_,i)=>({id:i+1,actorType:'users',actorId:i%2?'demo':'alice',actorDisplayName:i%2?'Demo':'Alice',message:i===49?'{file}':'Message '+i,timestamp:1766000000+i*120,messageParameters:i===49?{file:{type:'file',id:'123',name:'example.jpg'}}:{}}));
   const rooms=Array.from({length:25},(_,i)=>({token:'room'+i,displayName:'Test conversation '+i,lastActivity:1766000000-i*100,unreadMessages:i%3,isFavorite:i===0,lastMessage:messages[49]}));
   window.__calls=[];const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1kAAAAASUVORK5CYII=';window.__TAURI__={core:{invoke:async(cmd,args)=>{window.__calls.push({cmd,args}); if(cmd==='app_version')return '1.4.0';if(cmd==='accounts')return [{id:'a',username:'demo',server:'https://example.invalid:8443/'},{id:'b',username:'second',server:'https://example.invalid:8443/'}];if(cmd==='list_rooms')return rooms;if(cmd==='get_messages')return messages;if(cmd==='messages_since')return [];if(cmd==='history_search')return {matches:[messages[0]],scanned:50,truncated:false};if(cmd==='mention_candidates')return [{id:'alice',label:'Alice'}];if(cmd==='shared_items')return {file:[messages[49]]};if(cmd==='create_poll')return {id:3};if(cmd==='server_capabilities')return {capabilities:{spreed:{features:['reactions','edit-messages','delete-messages','talk-polls','rich-object-list-media']}}};if(cmd==='image_data')return png;if(cmd==='original_image')return png;if(cmd==='send_message'){await new Promise(r=>setTimeout(r,650));return {id:100+window.__calls.filter(x=>x.cmd==='send_message').length,actorType:'users',actorId:'demo',actorDisplayName:'Demo',message:args.message,timestamp:1766010000};}if(cmd==='desktop_state')return {callsEnabled:true,trayEnabled:true,trayAvailable:true,calls:[],messageNotifications:true,unreadCount:2};if(cmd==='check_update')return {status:'unconfigured',message:'Signed update not configured'};if(cmd==='participants')return [{displayName:'Demo'},{displayName:'Alice'}];return {};}}};
 });
 await page.goto(require('node:url').pathToFileURL(require('node:path').resolve('src/index.html')).href);
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='ui_ready'));
 await page.getByRole('button',{name:/Test conversation 0/}).first().click();
 await page.locator('.message').first().waitFor();
 assert.equal(await page.locator('#composer').isVisible(),true);
 await page.getByRole('button',{name:'Conversation details'}).click();
 await page.getByText('Alice',{exact:true}).last().waitFor();
 await page.locator('#closeInfo').click();
 await page.locator('#historySearch').click();await page.locator('#featureBody input').fill('Message');await page.locator('#featureBody').getByRole('button',{name:'Search',exact:true}).click();await page.getByText('1 matches · 50 messages checked').waitFor();await page.locator('#featureClose').click();
 await page.locator('#mentionUser').click();await page.locator('#featureBody').getByRole('button',{name:'Alice',exact:true}).click();assert.ok((await page.locator('#message').inputValue()).includes('@alice'));await page.locator('#message').fill('');
 await page.locator('#sharedItems').click();await page.locator('#featureBody').getByRole('button',{name:/example.jpg/}).first().waitFor();await page.locator('#featureClose').click();
 await page.locator('#newPoll').click();await page.locator('#featureBody input').first().fill('Choose');await page.locator('#featureBody textarea').fill('One\nTwo');await page.locator('#featureBody').getByRole('button',{name:'Create poll'}).click();await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='create_poll'));await page.locator('#featureDialog').waitFor({state:'hidden'});

 await page.locator('.message:not(.system)').first().hover();
 await page.locator('.message:not(.system)').first().getByRole('button',{name:'Reply'}).click();
 assert.equal(await page.locator('#composeContext').isVisible(),true);
 await page.locator('#cancelContext').click();
 for(const [width,height] of [[1280,720],[900,500],[760,480]]){
   await page.setViewportSize({width,height});
   const layout=await page.evaluate(()=>{const c=document.querySelector('#composer').getBoundingClientRect(),a=document.querySelector('.app').getBoundingClientRect(),m=document.querySelector('#messages');return {doc:document.documentElement.scrollHeight,viewport:innerHeight,composer:c.bottom,app:a.bottom,scroll:m.scrollHeight>m.clientHeight,width:document.documentElement.scrollWidth};});
   assert.equal(layout.doc,layout.viewport);assert.ok(layout.composer<=height+1);assert.equal(layout.width,width);assert.ok(layout.scroll);console.log(width,height,layout);
 }
 await page.locator('#jumpBottom').evaluate(e=>{document.querySelector('#messages').scrollTop=document.querySelector('#messages').scrollHeight});
 await page.getByRole('button',{name:'View example.jpg'}).click();
 assert.deepEqual(await page.evaluate(()=>window.__calls.find(x=>x.cmd==='open_image_window').args),{id:'a',fileId:123,name:'example.jpg'});
 assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='original_image').length),0);
 // Real keyboard path: Enter, Shift+Enter and IME confirmation plus composer emoji.
 const input=page.locator('#message');await input.fill('first');await input.press('Shift+Enter');await input.type('second');
 assert.equal(await input.inputValue(),'first\nsecond');
 await input.press('Enter');await page.waitForFunction(()=>window.__calls.filter(x=>x.cmd==='send_message').length===1);
 assert.equal(await input.inputValue(),'');await page.locator('.pendingSend').getByText('Sending…').waitFor();await page.locator('.pendingSend').waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>window.__calls.find(x=>x.cmd==='send_message').args.message),'first\nsecond');
 await input.fill('中文');await input.evaluate(e=>{e.dispatchEvent(new CompositionEvent('compositionstart'));e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing:true}));e.dispatchEvent(new CompositionEvent('compositionend'));});
 assert.equal(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='send_message').length),1);
 await page.getByRole('button',{name:'Insert emoji'}).click();await page.getByRole('button',{name:'thumbs up 赞'}).click();
 assert.ok((await input.inputValue()).includes('👍'));await page.locator('#sendButton').click();
 await page.waitForFunction(()=>window.__calls.filter(x=>x.cmd==='send_message').length===2);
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
 await viewer.getByRole('button',{name:'Close image'}).click();assert.equal(await viewer.evaluate(()=>window.__calls.filter(x=>x.cmd==='viewer_close').length),1);await viewer.close();
 page.on('dialog',dialog=>dialog.accept());
 await page.locator('#fullTalk').click();
 await page.getByRole('button',{name:/second ·/}).click();
 await page.locator('#fullTalk').click();
 assert.deepEqual(await page.evaluate(()=>window.__calls.filter(x=>x.cmd==='open_workspace').map(x=>x.args.id)),['a','b']);
 await page.locator('#manage').click();
 await page.waitForFunction(()=>document.getElementById('settingsVersion').textContent==='1.4.0');
 await page.locator('#testNotification').click();await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='test_notification'));
 await page.locator('#checkUpdate').click();
 await page.waitForFunction(()=>document.getElementById('updateStatus').textContent==='Signed update not configured');
 assert.equal(await page.locator('#manualUpdateHelp').isVisible(),true);
 assert.equal(await page.locator('#settingsInstallUpdate').isVisible(),false);
 await page.locator('#quitTalk').click();
 await page.waitForFunction(()=>window.__calls.some(x=>x.cmd==='quit_talk'));
 assert.deepEqual(errors,[]); await browser.close();console.log('UI smoke passed');
})().catch(e=>{console.error(e);process.exit(1)});
